import {
  act,
  afterEach,
  vi,
  expect,
  it,
  renderHookWithProviders,
  renderWithProviders,
  screen,
} from '@/test-utils';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';
import { MembershipSaveActions } from './CollectionPicker';
import { useMembershipDraft } from './useMembershipDraft';

afterEach(() => {
  vi.restoreAllMocks();
  clearTestSession();
});

it('reports only failures when every membership write and verification fails', async () => {
  signInForTest('owner');
  // Allow preflight reads, then fail all writes and their verification reads.
  let attemptedWrite = false;
  const send = vi.spyOn(pb, 'send').mockImplementation(async (_, options) => {
    if (options?.method === 'POST') attemptedWrite = true;
    if (!attemptedWrite && options?.method === 'GET') {
      return { items: [], page: 1, perPage: 1, totalItems: 0, totalPages: 0 };
    }
    throw new Error('Server unavailable');
  });
  const { result } = renderHookWithProviders(() => useMembershipDraft('owner', () => {}));
  for (const label of ['Fox', 'Owl']) {
    act(() =>
      result.current.toggle(
        {
          parent: 'collection',
          item: { kind: 'project', id: label },
          label,
          present: true,
        },
        false
      )
    );
  }
  await act(() => result.current.save());
  expect(send).toHaveBeenCalledWith(
    '/api/collections/craft_collection_projects/records',
    expect.objectContaining({ method: 'POST' })
  );
  renderWithProviders(<MembershipSaveActions draft={result.current} onClose={() => {}} />);
  expect(screen.getByRole('alert').textContent).toBe('Could not save Fox, Owl.');
});
