import { afterEach, expect, it, vi } from 'vitest';
import { googlePhoto } from './google-photo.js';

afterEach(() => vi.unstubAllGlobals());

it('brings all 20 Google photos into one batch and closes the session', async () => {
  const { pickPhotos } = await import('../src/utils/image/googlePhotos');
  const calls = [];
  vi.stubGlobal('fetch', async (url, init) => {
    if (init.method === 'DELETE') {
      calls.push('delete');
      return new Response();
    }
    if (url === '/api/google-photo') {
      const relay = new Request('https://example.org/api/google-photo', {
        method: 'POST',
        headers: { Origin: 'https://example.org' },
      });
      for (const [key, value] of new Headers(init.headers)) relay.headers.set(key, value);
      return googlePhoto(relay);
    }
    if (init.method === 'POST') {
      calls.push(JSON.parse(init.body).pickingConfig.maxItemCount);
      return Response.json({
        id: 'selected',
        pickerUri: 'https://photos.google.com/picker',
        mediaItemsSet: true,
      });
    }
    if (url instanceof URL) {
      const page = Number(url.searchParams.get('pageToken') ?? 1);
      return Response.json({
        mediaItems: [
          {
            type: 'PHOTO',
            createTime: '2026-12-10T02:00:00Z',
            mediaFile: { baseUrl: 'https://lh3.googleusercontent.com/' + page },
          },
        ],
        nextPageToken: page < 20 ? String(page + 1) : undefined,
      });
    }
    calls.push(new URL(url).pathname.split('=')[0]);
    return new Response('image', { headers: { 'Content-Type': 'image/jpeg' } });
  });
  const photos = await pickPhotos('example', new AbortController().signal, () => {}, 20);
  expect(photos).toHaveLength(20);
  expect(photos[0].lastModified).toBe(Date.parse('2026-12-10T02:00:00Z'));
  expect(calls).toEqual(['20', ...Array.from({ length: 20 }, (_, i) => '/' + (i + 1)), 'delete']);
});
