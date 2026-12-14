const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const failure = status => reply({ ok: false }, status);

export function contactFields(html, input) {
  const form = html
    .match(/<form\b[^>]*>[\s\S]*?<\/form>/gi)
    ?.find(value => value.includes('jetpack_contact_form_jwt'));
  const fields = new Map();
  for (const [tag] of form?.matchAll(/<(?:input|textarea)\b[^>]*>/gi) ?? []) {
    const name = tag.match(/\sname=["']([^"']+)["']/i)?.[1];
    if (name) fields.set(name, tag.match(/\svalue=["']([^"']*)["']/i)?.[1]);
  }
  const id = fields.get('contact-form-id');
  const data = new URLSearchParams({
    action: 'grunion-contact-form',
    jetpack_form_fill_duration: String(input.duration),
  });
  for (const key of ['contact-form-id', 'contact-form-hash', 'jetpack_contact_form_jwt']) {
    if (!fields.get(key)) throw new Error('Missing Jetpack form identity');
    data.set(key, fields.get(key));
  }
  for (const field of ['name', 'email', 'message']) {
    const key = 'g' + id + '-' + field;
    if (!fields.has(key)) throw new Error('Unexpected contact form');
    data.set(key, input[field]);
  }
  return data;
}

export function publicComments(rows, post) {
  return rows
    .filter(row => row.post === post && row.status === 'approved')
    .map(row => ({
      id: row.id,
      parent: row.parent,
      author: row.author_name,
      text: row.content.rendered
        .replace(/<br\s*\/?>|<\/p>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .trim(),
    }));
}

export function commentAccepted(status, location) {
  return [302, 303].includes(status) && /#comment-\d+$/.test(location);
}

async function readComments(config, post, page, signal) {
  const url = new URL('comments', config.api);
  url.search = new URLSearchParams({
    post: String(post),
    status: 'approve',
    order: 'asc',
    per_page: '100',
    page: String(page),
    _fields: 'id,post,parent,status,author_name,content',
  });
  // Spacefast supports manual redirects. Reject every non-2xx WordPress response.
  const response = await fetch(url, { signal, redirect: 'manual' });
  if (!response.ok) return failure(502);
  return reply({
    comments: publicComments(await response.json(), post),
    more: Number(response.headers.get('x-wp-totalpages')) > page,
  });
}

async function submitContact(config, input, signal) {
  const page = await fetch(config.contact, { signal, redirect: 'manual' });
  if (!page.ok) return failure(502);
  const body = contactFields(await page.text(), input);
  const url = new URL('/wp-admin/admin-ajax.php?action=grunion-contact-form', config.contact);
  const response = await fetch(url, {
    method: 'POST',
    body,
    headers: { Accept: 'application/json' },
    signal,
    redirect: 'manual',
  });
  return response.ok && (await response.json()).success === true
    ? reply({ ok: true })
    : failure(502);
}

async function commentAccount(request, config, signal) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token || !config.backend) return null;
  const endpoint = new URL(
    'api/collections/users/auth-refresh',
    config.backend.replace(/\/?$/, '/')
  );
  endpoint.searchParams.set('fields', 'record.id,record.email');
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: token },
    redirect: 'manual',
    signal,
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error('Account check unavailable');
  return (await response.json()).record;
}

function validEmail(email) {
  return (
    typeof email === 'string' && email.length <= 100 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
  );
}

export function commentFields(post, input, account) {
  if (input.account && account?.id !== input.account) return null;
  const email = input.account ? account.email : input.email;
  if (!validEmail(email)) return null;
  return new URLSearchParams({
    comment_post_ID: String(post),
    comment_parent: String(input.parent),
    author: input.name,
    email,
    comment: input.message,
  });
}

async function submitComment(config, post, input, request, signal) {
  const account = input.account ? await commentAccount(request, config, signal) : null;
  const body = commentFields(post, input, account);
  if (!body) return failure(401);
  if (!(await allowSubmission(body.get('email')))) return failure(429);
  const response = await fetch(new URL('/wp-comments-post.php', config.api), {
    method: 'POST',
    body,
    redirect: 'manual',
    signal,
  });
  await response.body?.cancel();
  if (commentAccepted(response.status, response.headers.get('location')))
    return reply({ ok: true });
  return failure([409, 429].includes(response.status) ? response.status : 502);
}

async function readInput(request, contact) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let raw = '',
    size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 24576) {
      await reader.cancel();
      return null;
    }
    raw += decoder.decode(value, { stream: true });
  }
  const input = JSON.parse(raw + decoder.decode());
  if (
    !input ||
    input.website ||
    typeof input.name !== 'string' ||
    (input.account !== undefined &&
      (contact ||
        typeof input.account !== 'string' ||
        !input.account ||
        input.account.length > 100)) ||
    typeof input.message !== 'string'
  )
    return null;
  const name = input.name.trim(),
    email = input.account ? '' : input.email?.trim(),
    message = input.message.trim();
  if (
    !name ||
    name.length > 100 ||
    /[\r\n]/.test(name) ||
    (!input.account && !validEmail(email)) ||
    !message ||
    message.length > 5000
  )
    return null;
  const parent = input.parent ?? 0;
  if (!Number.isSafeInteger(parent) || parent < 0) return null;
  return {
    name,
    email,
    message,
    parent,
    account: input.account,
    duration: Number.isSafeInteger(input.duration) ? input.duration : 0,
  };
}

// Best effort per worker. WordPress still handles moderation and spam filtering.
const submissions = new Map();
export async function allowSubmission(email) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(email.toLowerCase())
  );
  const key = new Uint8Array(digest).join('.');
  const now = Date.now();
  for (const [id, record] of submissions) {
    if (record.until > now) break;
    submissions.delete(id);
  }
  let record = submissions.get(key);
  if (!record) {
    if (submissions.size >= 5000) return false;
    record = { count: 0, until: now + 15 * 60_000 };
    submissions.set(key, record);
  }
  return ++record.count <= 5;
}

/** @returns {Promise<Response>} */
export async function blogRequest(request, config) {
  const url = new URL(request.url);
  const contact = url.pathname === '/api/blog/contact';
  const post = Number(url.searchParams.get('post'));
  if (
    contact
      ? !config.contact
      : url.pathname !== '/api/blog/comments' || !config.posts?.includes(post)
  )
    return failure(404);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    if (!contact && request.method === 'GET') {
      const page = Number(url.searchParams.get('page') ?? 1);
      if (!Number.isSafeInteger(page) || page < 1) return failure(400);
      return await readComments(config, post, page, controller.signal);
    }
    if (request.method !== 'POST') return failure(405);
    if (
      request.headers.get('origin') !== url.origin ||
      request.headers.get('content-type') !== 'application/json'
    )
      return failure(403);
    if (!contact && !config.open.includes(post)) return failure(403);
    const input = await readInput(request, contact).catch(() => null);
    if (!input) return failure(400);
    if (!contact) return await submitComment(config, post, input, request, controller.signal);
    if (!(await allowSubmission(input.email))) return failure(429);
    return await submitContact(config, input, controller.signal);
  } catch {
    return failure(502);
  } finally {
    clearTimeout(timer);
  }
}
