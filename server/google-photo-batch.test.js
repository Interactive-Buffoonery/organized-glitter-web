import { afterEach, expect, it, vi } from 'vitest';
import { googlePhoto } from './google-photo.js';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['all photos', 20, 0],
  ['video and failed download', 18, 2],
  ['temporary list error', 20, 0],
  ['persistent list error', 2, 1],
  ['Google rate limit', 2, 1],
  ['expired access', 2, 1],
  ['rate limit', 2, 1],
])(
  'reviews downloaded photos and closes the session with %s',
  async (scenario, count, skippedCount) => {
    const { pickPhotos } = await import('../src/utils/image/googlePhotos');
    const calls = [];
    let pageThreeRequests = 0;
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
        if (scenario === 'rate limit' && relay.headers.get('X-Picker-Page') === '3')
          return new Response(null, { status: 429 });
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
        if (page === 3) {
          pageThreeRequests++;
          if (scenario === 'Google rate limit') return new Response(null, { status: 429 });
          if (
            scenario === 'persistent list error' ||
            (scenario === 'temporary list error' && pageThreeRequests === 1)
          )
            return new Response(null, { status: 503 });
        }
        if (scenario === 'expired access' && page === 3) return new Response(null, { status: 401 });
        return Response.json({
          mediaItems: [
            {
              type: scenario === 'video and failed download' && page === 3 ? 'VIDEO' : 'PHOTO',
              createTime: '2026-12-10T02:00:00Z',
              mediaFile: { baseUrl: 'https://lh3.googleusercontent.com/' + page },
            },
          ],
          nextPageToken: page < 20 ? String(page + 1) : undefined,
        });
      }
      calls.push(new URL(url).pathname.split('=')[0]);
      if (scenario === 'video and failed download' && calls.at(-1) === '/5')
        return new Response(null, { status: 502 });
      return new Response('image', { headers: { 'Content-Type': 'image/jpeg' } });
    });
    const { photos, skipped, expired } = await pickPhotos(
      'example',
      new AbortController().signal,
      () => {},
      20
    );
    expect(photos).toHaveLength(count);
    expect(skipped).toHaveLength(skippedCount);
    expect(expired).toBe(scenario === 'expired access');
    expect(photos[0].lastModified).toBe(Date.parse('2026-12-10T02:00:00Z'));
    if (scenario.endsWith('list error')) expect(pageThreeRequests).toBe(2);
    if (count === 2) expect(skipped[0]).toContain('rest of your selection');
    if (scenario.endsWith('rate limit')) expect(skipped[0]).toContain('Wait a minute');
    if (scenario === 'expired access') expect(skipped[0]).toContain('reconnect');
    expect(calls.at(-1)).toBe('delete');
    if (scenario === 'video and failed download')
      expect(photos.at(-1).name).toBe('google-photo-20.jpeg');
    if (count === 20)
      expect(calls).toEqual([
        '20',
        ...Array.from({ length: 20 }, (_, i) => '/' + (i + 1)),
        'delete',
      ]);
  }
);
