import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { googlePhoto } from './google-photo.js';

// Run the relay without the optional timeout helper available in Node.
beforeEach(() => {
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout');
  Reflect.deleteProperty(AbortSignal, 'timeout');
  return () => {
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout);
  };
});

afterEach(() => vi.unstubAllGlobals());

const request = () =>
  new Request('https://example.org/api/google-photo', {
    method: 'POST',
    headers: {
      Origin: 'https://example.org',
      Authorization: 'Bearer example',
      'X-Picker-Session': 'selected',
    },
  });

function pickerResponse(baseUrl, type = 'PHOTO') {
  return Response.json({ mediaItems: [{ type, mediaFile: { baseUrl } }] });
}

// Only Google's network endpoints are simulated. No real private photo is needed.
it('returns just the selected image without caching or exposing its temporary URL', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(pickerResponse('https://lh3.googleusercontent.com/p/private'))
    .mockResolvedValueOnce(
      new Response('image bytes', { headers: { 'Content-Type': 'image/jpeg' } })
    );
  vi.stubGlobal('fetch', fetch);
  const result = await googlePhoto(request());
  expect(fetch).toHaveBeenLastCalledWith(
    'https://lh3.googleusercontent.com/p/private=w2048-h2048',
    expect.objectContaining({ headers: { Authorization: 'Bearer example' }, redirect: 'manual' })
  );
  expect(result.headers.get('Cache-Control')).toBe('no-store');
  expect(await result.text()).toBe('image bytes');
});

it.each([
  ['https://lh3.googleusercontent.com.example.org/p/private', 'PHOTO'],
  ['https://lh3.googleusercontent.com/p/private', 'VIDEO'],
  ['http://lh3.googleusercontent.com/p/private', 'PHOTO'],
])('refuses to send credentials for %s (%s)', async (url, type) => {
  const fetch = vi.fn().mockResolvedValue(pickerResponse(url, type));
  vi.stubGlobal('fetch', fetch);
  const result = await googlePhoto(request());
  expect(result.status).toBe(415);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([
  ['Origin', 'https://other.example.org'],
  ['Origin', 'null'],
  ['Sec-Fetch-Site', 'cross-site'],
])('rejects %s: %s before contacting Google', async (name, value) => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const submission = request();
  submission.headers.set(name, value);
  expect((await googlePhoto(submission)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});

it.each(['52428801', undefined, '1'])(
  'rejects an oversized image before sending a success status with Content-Length %s',
  async length => {
    const chunk = new Uint8Array(1024 * 1024);
    let count = 0;
    const body = new ReadableStream({
      pull(controller) {
        if (count++ === 51) controller.close();
        else controller.enqueue(chunk);
      },
    });
    const headers = new Headers({ 'Content-Type': 'image/png' });
    if (length) headers.set('Content-Length', length);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(pickerResponse('https://lh3.googleusercontent.com/p/private'))
        .mockResolvedValueOnce(new Response(body, { headers }))
    );
    expect((await googlePhoto(request())).status).toBe(415);
  }
);
