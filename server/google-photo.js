const maxPhotoBytes = 50 * 1024 * 1024;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const failure = status => new Response(null, { status, headers });

// Resolve the selection at Google. Never take a download URL from the browser.
/** @returns {Promise<Response>} */
export async function googlePhoto(request) {
  const authorization = request.headers.get('Authorization');
  const session = request.headers.get('X-Picker-Session');
  if (request.method !== 'POST' || !authorization?.startsWith('Bearer ') || !session) {
    return failure(400);
  }

  const options = {
    headers: { Authorization: authorization },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  };
  try {
    const list = new URL('https://photospicker.googleapis.com/v1/mediaItems');
    list.searchParams.set('sessionId', session);
    list.searchParams.set('pageSize', '1');
    const selection = await fetch(list, options);
    if (!selection.ok) return failure(selection.status === 401 ? 401 : 502);
    const { mediaItems, nextPageToken } = await selection.json();
    const item = mediaItems?.[0];
    if (nextPageToken || mediaItems?.length !== 1 || item.type !== 'PHOTO') return failure(415);

    const url = new URL(item.mediaFile.baseUrl);
    if (
      !/^https:\/\/lh\d+\.googleusercontent\.com$/.test(url.origin) ||
      url.username ||
      url.password
    ) {
      return failure(415);
    }
    const image = await fetch(url.href + '=w2048-h2048', options);
    if (!image.ok) return failure(502);
    const type = image.headers.get('Content-Type')?.split(';')[0];
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type)) return failure(415);
    if (!image.body || Number(image.headers.get('Content-Length')) > maxPhotoBytes) {
      await image.body?.cancel();
      return failure(415);
    }
    let received = 0;
    const capped = image.body.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          received += chunk.byteLength;
          if (received > maxPhotoBytes) controller.error(new Error('Photo too large'));
          else controller.enqueue(chunk);
        },
      })
    );
    return new Response(capped, { headers: { ...headers, 'Content-Type': type } });
  } catch {
    return failure(502);
  }
}
