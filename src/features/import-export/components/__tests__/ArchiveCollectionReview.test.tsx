import { expect, it, renderWithProviders, screen, userEvent } from '@/test-utils';
import { ArchiveCollectionReview } from '../ArchiveCollectionReview';

const saved = { name: 'Spring', description: '', start_day: '', end_day: '' };

it('returns only the chosen typed item when a kit and page share an ID', async () => {
  const user = userEvent.setup();
  const selection = Promise.withResolvers<readonly string[]>();
  renderWithProviders(
    <ArchiveCollectionReview
      review={{
        saved,
        archived: { ...saved, restore_key: 'spring' },
        additions: [
          { ref: 'project:same', kind: 'project', label: 'Rain' },
          { ref: 'coloring-page:same', kind: 'page', label: 'Flowers, page 2' },
        ],
        keptMembershipCount: 1,
        unavailableMembershipCount: 0,
      }}
      decide={selection.resolve}
    />
  );
  expect(screen.getByRole('button', { name: 'Add 2 items' })).toBeEnabled();
  await user.click(screen.getByRole('checkbox', { name: /Rain/ }));
  await user.click(screen.getByRole('button', { name: 'Add 1 item' }));
  expect(await selection.promise).toStrictEqual(['coloring-page:same']);
});
