import {
  act,
  expect,
  it,
  renderHookWithProviders,
  renderWithProviders,
  screen,
} from '@/test-utils';
import { MembershipSaveActions } from './CollectionPicker';
import { useMembershipDraft } from './useMembershipDraft';

it('does not claim other edits succeeded when a save loses its session', async () => {
  const { result } = renderHookWithProviders(() => useMembershipDraft('signed-out', () => {}));
  act(() =>
    result.current.toggle(
      {
        parent: 'collection',
        item: { kind: 'project', id: 'kit' },
        label: 'Fox',
        present: true,
      },
      false
    )
  );
  await act(() => result.current.save());
  renderWithProviders(<MembershipSaveActions draft={result.current} onClose={() => {}} />);
  expect(screen.getByRole('alert').textContent).toBe('Could not save Fox.');
});
