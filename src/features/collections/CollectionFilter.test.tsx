import { useState } from 'react';
import {
  afterEach,
  createTestQueryClient,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
  vi,
} from '@/test-utils';
import { AuthContext } from '@/contexts/AuthContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { CollectionFilter } from './CollectionFilter';

afterEach(() => vi.unstubAllEnvs());

function Picker() {
  const [value, setValue] = useState<string[] | null>(null);
  return <CollectionFilter value={value} onChange={setValue} />;
}

function renderPicker(names: string[]) {
  vi.stubEnv('OG_BETA_FEATURES', 'og-collections');
  vi.stubEnv('VITE_POCKETBASE_URL', 'http://localhost:8090');
  const queryClient = createTestQueryClient();
  const visibility = { kits: true, pages: true, history: false };
  queryClient.setQueryData(queryKeys.dashboardSettings.verticals('owner'), {
    diamond_painting: true,
    coloring_books: true,
  });
  const items = names.map(name => ({ id: name, name, covers: [], projectCount: 1, pageCount: 2 }));
  queryClient.setQueryData(['collections', 'owner', 'options', '', visibility], {
    pageParams: [1],
    pages: [{ items, totalPages: 1, totalItems: items.length }],
  });
  for (const item of items)
    queryClient.setQueryData(['collections', 'owner', 'selection', [item.id]], [item]);
  renderWithProviders(
    <AuthContext.Provider
      value={{
        user: { id: 'owner', created: '', updated: '' },
        isAuthenticated: true,
        isLoading: false,
        initialCheckComplete: true,
        signOut: async () => ({ success: true, error: null }),
      }}
    >
      <Picker />
    </AuthContext.Provider>,
    { queryClient }
  );
}

it('hides the picker for an empty shelf', () => {
  renderPicker([]);
  expect(screen.queryByRole('button', { name: /Collections/ })).not.toBeInTheDocument();
});

it('keeps an empty selection distinct from Entire Library until Done', async () => {
  const user = userEvent.setup();
  renderPicker(['Spring']);
  await user.click(screen.getByRole('button', { name: 'Collections Entire Library' }));
  const spring = screen.getByRole('checkbox', { name: /Spring/ });
  await user.click(spring);
  expect(screen.getByRole('status')).toHaveTextContent('1 selected');
  await user.click(spring);
  expect(screen.getByRole('button', { name: 'Entire Library' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await user.click(screen.getByRole('button', { name: 'Entire Library' }));
  await user.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.getByRole('button', { name: 'Collections Entire Library' })).toBeVisible();
});
