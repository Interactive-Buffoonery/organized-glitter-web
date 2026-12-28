import { onTestFinished } from 'vitest';
import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';
import { queryKeys } from '@/hooks/queries/queryKeys';
import type { ColorKey } from '@/services/pocketbase/colorKeys.service';
import {
  act,
  createTestQueryClient,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
} from '@/test-utils';
import { ColorKeyEntry } from '../ColorKeyEntry';

const row: ColorKey = {
  collectionName: 'coloring_page_color_keys',
  collectionId: 'keys',
  user: 'owner',
  page: 'page',
  created: '2026-01-01 00:00:00',
  updated: '2026-01-01 00:00:00',
  id: 'a',
  position: 0,
  symbol: 'u:0031',
  code: '100',
  color_name: '',
  swatch: '',
  tried: [],
  note: '',
};

function openEntry() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(queryKeys.coloring.colorKeys.history('owner'), [
    { code: '101', color_name: '', swatch: '' },
    { code: '102', color_name: '', swatch: '' },
  ]);
  const saveRef = { current: null as (() => Promise<boolean>) | null };
  const entry = (color: ColorKey) => (
    <ColorKeyEntry
      pageId="page"
      userId="owner"
      target={{ row: color, symbol: color.symbol, position: 0 }}
      positionForNew={1}
      saveRef={saveRef}
      onClose={() => {}}
      onLeave={() => {}}
    />
  );
  const { rerender } = renderWithProviders(entry(row), { queryClient });
  return {
    refresh: (changes: Partial<ColorKey>) => rerender(entry({ ...row, ...changes })),
    queryClient,
    saveRef,
  };
}

it('keeps a draft when another device changes the symbol', async () => {
  const user = userEvent.setup();
  const { refresh } = openEntry();
  await user.type(screen.getByRole('textbox', { name: /^Note/ }), 'shadow');
  refresh({ symbol: 'u:0032' });
  expect(screen.getByRole('textbox', { name: /^Note/ })).toHaveValue('shadow');
});

it('leaves a refreshed code alone when moving on without edits', async () => {
  const { refresh, saveRef, queryClient } = openEntry();
  refresh({ code: '200' });
  await saveRef.current!();
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
  expect(screen.getByRole('combobox', { name: 'Code' })).toHaveValue('200');
});

it('selects the last earlier code on the first ArrowUp', async () => {
  const user = userEvent.setup();
  openEntry();
  const code = screen.getByRole('combobox', { name: 'Code' });
  await user.clear(code);
  await user.type(code, '10{ArrowUp}{Enter}');
  expect(code).toHaveValue('102');
});

it('keeps a typed tried code when another device fills the list first', async () => {
  const user = userEvent.setup();
  signInForTest('owner');
  onTestFinished(clearTestSession);
  const { refresh, saveRef } = openEntry();
  const input = screen.getByRole('textbox', { name: 'Add a code you tried' });
  await user.type(input, '999');
  refresh({ tried: Array.from({ length: 20 }, (_, index) => `${index + 1}`) });
  await act(async () => {
    await saveRef.current!();
  });
  expect(screen.getByRole('alert')).toHaveTextContent('Tried codes can list up to 20 codes.');
  expect(input).toHaveValue('999');
  expect(input).toBeEnabled();
});
