import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { installPointerAndScrollStubs } from '@/test-utils/pointerAndScroll';
import KitChart from '../KitChart';

// Keep destructive writes at the PocketBase boundary and check which row is deleted.
const store = vi.hoisted(() => ({ getFullList: vi.fn(), getOne: vi.fn(), delete: vi.fn() }));
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: { isValid: true, record: { id: 'owner' } },
    collection: () => store,
    filter: () => '',
  },
}));

afterEach(() => vi.unstubAllEnvs());

async function openChart() {
  vi.stubEnv('OG_BETA_FEATURES', 'og-kit-colors');
  installPointerAndScrollStubs();
  const user = userEvent.setup();
  const row = {
    id: 'red',
    updated: '2026-12-01 00:00:00.000Z',
    user: 'owner',
    project: 'kit',
    catalog: 'DMC',
    code: '321',
    name: 'Red',
    symbol: 'B',
    drill_type: 'Square',
    bags_required: 2,
    bags_short: 1,
    color_problem: '',
  };
  store.getFullList.mockResolvedValue([row]);
  store.getOne.mockResolvedValue(row);
  store.delete.mockClear();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <KitChart project={{ id: 'kit', userId: 'owner', title: 'Evening in the Garden' }} />
    </QueryClientProvider>
  );
  await user.click(await screen.findByRole('button', { name: /Color chart/ }));
  await screen.findByText('DMC 321');
  return user;
}

it('deletes only the saved row after confirmation, even with unsaved edits', async () => {
  const user = await openChart();
  await user.click(screen.getByRole('button', { name: /DMC 321/ }));
  await user.clear(screen.getByLabelText('Symbol'));
  await user.type(screen.getByLabelText('Symbol'), 'X');
  const remove = screen.getByRole('button', { name: 'Delete color' });
  await user.click(remove);
  const dialog = screen.getByRole('alertdialog', { name: 'Delete DMC 321?' });
  expect(dialog).toHaveAccessibleDescription(/Red \(Square, symbol B\).*Evening in the Garden/);
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(store.delete).toHaveBeenCalledTimes(0);
  expect(screen.getByLabelText('Symbol')).toHaveValue('X');
  await user.click(remove);
  store.getFullList.mockResolvedValue([]);
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete color' })
  );
  expect(await screen.findByText('0 colors')).toBeVisible();
  expect(store.delete).toHaveBeenCalledExactlyOnceWith('red');
});

it('finds a swatch by name and changes it by code with the keyboard', async () => {
  const user = await openChart();
  await user.click(screen.getByRole('button', { name: 'Add color' }));
  const input = screen.getByRole('combobox', { name: 'Color' });
  await user.type(screen.getByLabelText('Symbol'), 'X');
  await user.click(input);
  await user.keyboard('{Escape}');
  expect(screen.getByLabelText('Symbol')).toHaveValue('X');
  await user.type(input, 'salmon');
  expect(input).toBeInvalid();
  await user.click(screen.getByRole('option', { name: /DMC 761 Salmon Light/ }));
  await user.click(screen.getByRole('button', { name: /DMC 761/ }));
  await user.type(screen.getByRole('combobox', { name: 'Color' }), '310{Escape}');
  await user.click(screen.getByRole('button', { name: /DMC 761/ }));
  await user.type(screen.getByRole('combobox', { name: 'Color' }), '310{Enter}');
  expect(screen.getByRole('button', { name: /DMC 310, Black/ })).toBeVisible();
});

it('keeps a color changed on another device after the editor opened', async () => {
  const user = await openChart();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Show colors' }), 'Square');
  await user.type(screen.getByRole('searchbox', { name: 'Search colors' }), '321');
  await user.click(screen.getByRole('button', { name: /DMC 321/ }));
  await user.click(screen.getByRole('button', { name: 'Delete color' }));
  const [saved] = await store.getFullList();
  const changed = {
    ...saved,
    code: '310',
    name: 'Black',
    drill_type: 'Round',
    updated: '2026-12-02 00:00:00.000Z',
  };
  store.getOne.mockResolvedValue(changed);
  store.getFullList.mockResolvedValue([changed]);
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete color' })
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(/changed/);
  expect(store.delete).toHaveBeenCalledTimes(0);
  await user.click(screen.getByRole('button', { name: 'Back to chart' }));
  expect(await screen.findByRole('button', { name: /DMC 310/ })).toBeVisible();
});
