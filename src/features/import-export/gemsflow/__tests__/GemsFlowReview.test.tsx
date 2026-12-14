import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { GemsFlowReview } from '../GemsFlowReview';
import type { GemsFlowImportPlan } from '../match';
import type { GemsFlowKit } from '../reader';

it('keeps a skipped match out of the import after changing the new kit selection', async () => {
  const user = userEvent.setup();
  const kit = (itemId: string): GemsFlowKit => ({
    title: itemId,
    itemId,
    sourceId: itemId,
    status: 'stash',
    notes: '',
    tags: [],
  });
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
  await user.selectOptions(screen.getByLabelText('Action for Fox'), 'Skip');
  await user.click(screen.getByRole('button', { name: 'New kits (2)' }));
  await user.click(screen.getByRole('button', { name: 'Clear all' }));
  await user.click(screen.getByLabelText('Select Stars'));
  await user.click(screen.getByRole('button', { name: 'Import 1 kit' }));
  expect(submitted[0].create).toEqual([kits[2]]);
  expect(submitted[0].fill).toEqual([]);
  expect(submitted[0].related.size).toBe(0);
});
