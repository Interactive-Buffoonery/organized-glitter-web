import { act, expect, it, renderHookWithProviders, vi } from '@/test-utils';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { useDataArchiveImport } from '../useDataArchiveImport';

it('aborts the pending archive request when cancelled', async () => {
  // Keep the capabilities request at the PocketBase boundary while cancelling a multipart import.
  vi.spyOn(pb.authStore, 'isValid', 'get').mockReturnValue(true);
  vi.spyOn(pb.authStore, 'token', 'get').mockReturnValue('test-token');
  vi.spyOn(pb.authStore, 'record', 'get').mockReturnValue({
    id: 'user-one',
    collectionId: '_pb_users_auth_',
    collectionName: 'users',
  });
  const request = Promise.withResolvers<never>();
  const send = vi.spyOn(pb, 'send').mockReturnValue(request.promise);
  try {
    const { result } = renderHookWithProviders(() => useDataArchiveImport());
    await act(async () => {
      const pending = result.current.importArchive([
        new File([], 'one.zip'),
        new File([], 'two.zip'),
      ]);
      const signal = send.mock.calls[0][1]?.signal;
      expect(signal?.aborted).toBe(false);
      result.current.cancelImport();
      request.reject(new DOMException('Cancelled', 'AbortError'));
      await pending;
      expect(signal?.aborted).toBe(true);
    });
  } finally {
    vi.restoreAllMocks();
  }
});
