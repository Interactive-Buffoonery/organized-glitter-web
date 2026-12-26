import { eventSubmission, eventUpdate } from './event-submission';
import { decode } from 'html-entities';

interface CommentRow {
  id: number;
  parent: number;
  author: string;
  text: string;
}

function init(root: HTMLElement) {
  const post = root.dataset.post;
  const submittingEvent = root.id === 'submit-event';
  const form = root.querySelector('form');
  const result = root.querySelector<HTMLElement>('[data-result]')!;
  const cancel = root.querySelector<HTMLButtonElement>('[data-cancel]');
  const discussion = root.querySelector<HTMLElement>('[data-discussion]');
  const more = root.querySelector<HTMLButtonElement>('[data-more]');
  const loadStatus = root.querySelector<HTMLElement>('[data-load-status]');
  const submit = form?.querySelector<HTMLButtonElement>('button[type=submit]');
  const fallback = root.querySelector<HTMLElement>('[data-fallback]');
  const endpoint = post ? '/api/blog/comments?post=' + post : '/api/blog/contact';
  const comments = new Map<number, CommentRow>();
  let parent = 0;
  let page = 1;
  let loadVersion = 0;
  let started = performance.now();

  function replyTo(id: number, author?: string) {
    if (!form || !cancel || !submit) return;
    parent = id;
    form.querySelector('h3')!.textContent = id ? 'Reply to ' + author : 'Leave a comment';
    submit.textContent = id ? 'Post reply' : 'Post comment';
    cancel.hidden = !id;
    result.textContent = '';
    form.querySelector('textarea')!.focus();
  }

  function render() {
    if (!discussion) return;
    const threads = new Map<number, HTMLElement>();
    for (const row of comments.values()) {
      const article = document.createElement('article');
      article.id = 'comment-' + row.id;
      const author = document.createElement('strong');
      author.textContent = decode(row.author);
      const text = document.createElement('p');
      text.textContent = decode(row.text);
      article.append(author, text);
      if (form) {
        const reply = document.createElement('button');
        reply.type = 'button';
        reply.className = 'text-action';
        reply.textContent = 'Reply';
        reply.setAttribute('aria-label', 'Reply to ' + author.textContent);
        reply.onclick = () => {
          if (!submit?.disabled) replyTo(row.id, author.textContent);
        };
        article.append(reply);
      }
      threads.set(row.id, article);
    }
    discussion.replaceChildren();
    for (const row of comments.values()) {
      const article = threads.get(row.id)!;
      const target = threads.get(row.parent);
      (target && !article.contains(target) ? target : discussion).append(article);
    }
  }

  async function load(reset = false) {
    if (!more || !loadStatus) return;
    const version = ++loadVersion;
    more.disabled = true;
    loadStatus.textContent = 'Loading comments…';
    try {
      const response = await fetch(endpoint + '&page=' + (reset ? 1 : page));
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (version !== loadVersion) return;
      if (reset) {
        comments.clear();
        page = 1;
      }
      for (const row of data.comments) comments.set(row.id, row);
      render();
      page++;
      more.hidden = !data.more;
      more.textContent = 'Show more comments';
      loadStatus.textContent = comments.size || !form ? '' : 'No comments yet.';
    } catch {
      if (version !== loadVersion) return;
      loadStatus.textContent = 'Comments couldn’t load.';
      more.textContent = 'Try again';
      more.hidden = false;
    } finally {
      if (version === loadVersion) more.disabled = false;
    }
  }

  if (more) {
    more.onclick = () => void load();
    void load();
  }
  if (!form || !submit) return;
  if (cancel)
    cancel.onclick = () => {
      if (!submit.disabled) replyTo(0);
    };
  const preview = form.querySelector<HTMLElement>('[data-preview]');
  const publicName = form.querySelector<HTMLInputElement>('[name="name"]')!;
  function updatePreview() {
    if (!preview) return;
    const name = publicName.value.trim();
    preview.hidden = !name;
    preview.textContent = name ? 'Comment as ' + name : '';
  }
  publicName.addEventListener('input', updatePreview);
  updatePreview();
  const signInMessage = 'Please sign in again or comment as a guest. Your text is still here.';
  submit.disabled = false;
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const values = new FormData(form);
    const payload = root.dataset.eventKey
      ? eventUpdate(form, values, root.dataset.eventKey)
      : submittingEvent
        ? eventSubmission(form, values)
        : Object.fromEntries(values);
    if (!payload) return;
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (post && values.has('account')) {
      const login = form.querySelector<HTMLElement & { commentToken?: () => string | null }>(
        '#comment-login-root'
      );
      const token = login?.commentToken?.();
      if (!token) {
        result.textContent = signInMessage;
        result.focus();
        return;
      }
      headers.set('Authorization', 'Bearer ' + token);
    }
    const fields = form.querySelectorAll('input,textarea');
    const craft = form.querySelector('select');
    if (craft) craft.disabled = true;
    for (const field of fields) field.setAttribute('readonly', '');
    submit.disabled = true;
    if (fallback) fallback.hidden = true;
    result.textContent = 'Sending…';
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        redirect: 'error',
        body: JSON.stringify({
          ...payload,
          parent,
          duration: Math.round((performance.now() - started) / 1000),
        }),
      });
      if (response.status === 401) {
        result.textContent = signInMessage;
        return;
      }
      if (response.status === 400) {
        result.textContent = submittingEvent
          ? 'Please check your contact and event details.'
          : 'Please check your name, email and message.';
        return;
      }
      if (response.status === 429 || response.status === 409) {
        result.textContent =
          response.status === 429
            ? 'Please wait a little while before sending again.'
            : 'That comment has already been submitted.';
        return;
      }
      if (!response.ok || (await response.json()).ok !== true) throw new Error();
      form.reset();
      updatePreview();
      started = performance.now();
      if (post) {
        replyTo(0);
        result.textContent = 'Thanks! Your comment may need approval before it appears.';
        void load(true);
      } else if (root.dataset.eventKey) {
        result.textContent = 'Thanks! I’ll review your update.';
      } else {
        result.textContent = submittingEvent
          ? 'Thanks! I’ll review your event before it appears on the calendar.'
          : 'Thanks! Your message was sent.';
      }
    } catch {
      result.textContent =
        'I couldn’t confirm that went through. Your text is still here. Please try again later.';
      if (fallback) fallback.hidden = false;
    } finally {
      if (craft) craft.disabled = false;
      for (const field of fields) field.removeAttribute('readonly');
      submit.disabled = false;
      result.focus();
    }
  };
}
document.querySelectorAll<HTMLElement>('.reader').forEach(init);
