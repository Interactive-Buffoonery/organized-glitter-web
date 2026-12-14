import { afterEach, expect, it, vi } from 'vitest';
import { googlePhoto } from './google-photo.js';

afterEach(() => vi.unstubAllGlobals());

const request = () =>
  new Request('https://example.org/api/google-photo', {
    method: 'POST',
    headers: { Authorization: 'Bearer example', 'X-Picker-Session': 'selected' },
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
    expect.objectContaining({ headers: { Authorization: 'Bearer example' }, redirect: 'error' })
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

it('rejects an oversized image before streaming it to the browser', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(pickerResponse('https://lh3.googleusercontent.com/p/private'))
      .mockResolvedValueOnce(
        new Response('image', {
          headers: {
            'Content-Type': 'image/png',
            'Content-Length': '52428801',
          },
        })
      )
  );
  expect((await googlePhoto(request())).status).toBe(415);
});
