import { afterEach, expect, it, vi } from 'vitest';
import { PhotosAccessExpired, pickPhoto } from './googlePhotos';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Simulate Google and the same-origin download endpoint without real OAuth credentials.
it('waits for Google to finish and deletes the session even when the download fails', async () => {
  vi.useFakeTimers();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        id: 'one',
        pickerUri: 'https://photos.google.com/picker/private',
        pollingConfig: { pollInterval: '2s', timeoutIn: '30s' },
      })
    )
    .mockResolvedValueOnce(Response.json({ mediaItemsSet: true }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response());
  vi.stubGlobal('fetch', fetch);
  const open = vi.fn();
  const result = pickPhoto('example', new AbortController().signal, open).catch(error => error);
  await vi.advanceTimersByTimeAsync(1999);
  expect(open).toHaveBeenCalledWith('https://photos.google.com/picker/private/autoclose');
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  const failure = await result;
  expect(failure).toBeInstanceOf(Error);
  expect(failure).not.toBeInstanceOf(PhotosAccessExpired);
  expect(fetch).toHaveBeenLastCalledWith(
    'https://photospicker.googleapis.com/v1/sessions/one',
    expect.objectContaining({ method: 'DELETE' })
  );
});
