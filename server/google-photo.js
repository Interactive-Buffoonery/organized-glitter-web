const maxPhotoBytes = 50 * 1024 * 1024;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Resolve the selection at Google. Never take a download URL from the browser.
/** @returns {Promise<Response>} */
export async function googlePhoto(request) {
  const result = new Headers(headers);
  const failure = status => new Response(null, { status, headers: result });
  const site = request.headers.get('Sec-Fetch-Site');
  if (
    request.headers.get('Origin') !== new URL(request.url).origin ||
    (site !== null && site !== 'same-origin')
  ) {
    return failure(403);
  }

  const authorization = request.headers.get('Authorization');
  const session = request.headers.get('X-Picker-Session');
  if (request.method !== 'POST' || !authorization?.startsWith('Bearer ') || !session) {
    return failure(400);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  const options = {
    headers: { Authorization: authorization },
    redirect: 'manual',
    cache: 'no-store',
    signal: controller.signal,
  };
  try {
    const list = new URL('https://photospicker.googleapis.com/v1/mediaItems');
    list.searchParams.set('sessionId', session);
    list.searchParams.set('pageSize', '1');
    const batch = request.headers.get('X-Picker-Batch') === '1';
    const page = request.headers.get('X-Picker-Page');
    if (batch && page) list.searchParams.set('pageToken', page);
    const selection = await fetch(list, options);
    if (!selection.ok)
      return failure([401, 429].includes(selection.status) ? selection.status : 502);
    const { mediaItems, nextPageToken } = await selection.json();
    if (batch && nextPageToken) result.set('X-Picker-Page', nextPageToken);
    const item = mediaItems?.[0];
    if ((!batch && nextPageToken) || mediaItems?.length !== 1 || item.type !== 'PHOTO')
      return failure(415);

    const url = new URL(item.mediaFile.baseUrl);
    if (
      !/^https:\/\/lh\d+\.googleusercontent\.com$/.test(url.origin) ||
      url.username ||
      url.password
    ) {
      return failure(415);
    }
    const image = await fetch(url.href + '=w2048-h2048', options);
    if (!image.ok) return failure(image.status === 429 ? 429 : 502);
    const type = image.headers.get('Content-Type')?.split(';')[0];
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type)) return failure(415);
    if (!image.body || Number(image.headers.get('Content-Length')) > maxPhotoBytes) {
      await image.body?.cancel();
      return failure(415);
    }
    // Check actual bytes before committing success, even for chunked downloads.
    const reader = image.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxPhotoBytes) {
        await reader.cancel();
        return failure(415);
      }
      chunks.push(value);
    }
    if (!received) return failure(415);
    // Reuse the chunks instead of allocating a second image-sized buffer.
    const body = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });
    result.set('Content-Type', type);
    if (batch && item.createTime) result.set('X-Photo-Time', item.createTime);
    return new Response(body, { headers: result });
  } catch {
    return failure(502);
  } finally {
    clearTimeout(timer);
  }
}
