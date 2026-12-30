import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { GemsFlowReview } from '../GemsFlowReview';
import type { GemsFlowImportPlan } from '../match';
import type { GemsFlowKit } from '../reader';

const kit = (title: string, tags: string[] = []): GemsFlowKit => ({
  title,
  itemId: title,
  sourceId: title,
  status: 'stash',
  notes: '',
  tags,
});

const emptyExport = (kits: GemsFlowKit[]) => ({
  kits,
  photos: [],
  kitColors: [],
  timeEntries: [],
  warnings: [],
  drillStock: [],
  customColors: [],
  tags: [],
});

it('keeps a skipped match out of the import after changing the new kit selection', async () => {
  const user = userEvent.setup();
  const kits = [kit('Fox'), kit('Moon'), kit('Stars')];
  const data = {
    kits,
    photos: [],
    kitColors: [],
    timeEntries: [{ kitItemId: 'Fox', itemId: 'session', minutes: 75 }],
    warnings: [],
    drillStock: [],
    customColors: [],
    tags: [],
  };
  const submitted: GemsFlowImportPlan[] = [];
  render(
    <GemsFlowReview
      data={data}
      library={[{ ...kits[0], id: 'saved', hasTimeEntries: false }]}
      accountId="account"
      onImport={plan => submitted.push(plan)}
      onBack={() => {}}
    />
  );
  const action = screen.getByLabelText('Action for Fox');
  expect(screen.getByRole('button', { name: 'To review (1)' })).toBeVisible();
  const savedKit = screen.getByRole('link', {
    name: 'View Fox in your Library (opens in a new tab)',
  });
  expect(savedKit).toHaveAttribute('href', '/projects/saved');
  expect(savedKit).toHaveAttribute('target', '_blank');
  expect(action).toHaveDisplayValue('Add missing details');
  await user.selectOptions(action, 'Import as a separate kit');
  expect(screen.getByRole('button', { name: 'Import 3 kits' })).toBeEnabled();
  await user.selectOptions(action, 'Skip this kit');
  await user.click(screen.getByRole('button', { name: 'New kits (2)' }));
  await user.click(screen.getByRole('button', { name: 'Clear all' }));
  await user.click(screen.getByLabelText('Select Stars'));
  await user.click(screen.getByRole('button', { name: 'Import 1 kit' }));
  expect(submitted[0].create).toEqual([kits[2]]);
  expect(submitted[0].fill).toEqual([]);
  expect(submitted[0].related.size).toBe(0);
});

it('imports just the selected list even when all kits have been skipped', async () => {
  const user = userEvent.setup();
  const data = {
    kits: [],
    photos: [],
    kitColors: [],
    timeEntries: [],
    warnings: [],
    tags: [],
    customColors: [{ itemId: 'custom-color-1', code: 'rose' }],
    drillStock: [
      {
        itemId: 'stock-1',
        catalog: 'DMC',
        code: '310',
        round: 0.5,
        square: 0,
        special: 0,
        crystalRound: 0,
        crystalSquare: 0,
        crystalSpecial: 0,
      },
    ],
  };
  const submitted: GemsFlowImportPlan[] = [];
  render(
    <GemsFlowReview
      data={data}
      library={[]}
      accountId="account"
      onImport={plan => submitted.push(plan)}
      onBack={() => {}}
    />
  );
  await user.click(screen.getByRole('checkbox', { name: 'Spare drills (1)' }));
  await user.click(screen.getByRole('button', { name: 'Import 1 list entry' }));
  expect(submitted[0].lists).toEqual(data.customColors);
});

it('names a kit that is too large and offers only the others', () => {
  const tooMany = Array.from({ length: 101 }, (_, i) => `tag-${i}`);
  const kits = [kit('Fox'), kit('Enormous', tooMany)];
  render(
    <GemsFlowReview
      data={emptyExport(kits)}
      library={[]}
      accountId="account"
      onImport={() => {}}
      onBack={() => {}}
    />
  );
  expect(screen.getByRole('status')).toHaveTextContent('Enormous');
  expect(screen.getByText('1 of 1 selected')).toBeVisible();
  expect(screen.getAllByRole('checkbox', { name: /^Select / })).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Import 1 kit' })).toBeEnabled();
});

it('says when a match is too large to import as a separate kit', async () => {
  const user = userEvent.setup();
  const kit: GemsFlowKit = {
    title: 'Fox',
    itemId: 'Fox',
    sourceId: 'Fox',
    status: 'stash',
    notes: 'Blue wax',
    tags: Array.from({ length: 101 }, (_, i) => `tag-${i}`),
  };
  render(
    <GemsFlowReview
      data={emptyExport([kit])}
      library={[{ ...kit, id: 'saved', notes: '', tags: ['Animals'], hasTimeEntries: false }]}
      accountId="account"
      onImport={() => {}}
      onBack={() => {}}
    />
  );
  const action = screen.getByLabelText('Action for Fox');
  expect(screen.getByText('Blue wax')).toBeInTheDocument();
  await user.selectOptions(action, 'Import as a separate kit');
  expect(screen.getByText('Too large to import')).toBeVisible();
  expect(screen.queryByText('Blue wax')).not.toBeInTheDocument();
  await user.selectOptions(action, 'Add missing details');
  expect(screen.getByRole('button', { name: 'Import 1 kit' })).toBeEnabled();
});

it('omits the skipped session warning when every kit was already imported', () => {
  const fox = kit('Fox');
  render(
    <GemsFlowReview
      data={{
        ...emptyExport([fox]),
        warnings: [{ code: 'zero_minutes', file: 'sessions.csv' }],
      }}
      library={[{ ...fox, id: 'saved', gemsFlowItemIds: [fox.itemId], hasTimeEntries: false }]}
      accountId="account"
      onImport={() => {}}
      onBack={() => {}}
    />
  );
  expect(screen.getByRole('button', { name: 'Imported (1)' })).toBeVisible();
  expect(screen.queryByText(/lasted 0 minutes/)).not.toBeInTheDocument();
});
