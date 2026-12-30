import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { GemsFlowReview } from '../GemsFlowReview';
import type { GemsFlowImportPlan } from '../match';
import type { GemsFlowExport } from '../reader';

it('clears only search matches and totals the sessions still being imported', async () => {
  const user = userEvent.setup();
  const data: GemsFlowExport = {
    kits: [
      { title: 'Blue Moon', company: 'Art' },
      { title: 'Stars', company: 'Blue Sky' },
      { title: 'Sunrise', company: 'Art' },
    ].map(kit => ({
      ...kit,
      itemId: kit.title,
      sourceId: kit.title,
      status: 'stash',
      notes: '',
      tags: [],
    })),
    timeEntries: [
      { kitItemId: 'Stars', itemId: 'night', minutes: 20 },
      { kitItemId: 'Sunrise', itemId: 'day', minutes: 75 },
    ],
    tags: [],
    kitColors: [],
    photos: [],
    drillStock: [],
    customColors: [],
    warnings: [],
  };
  const submitted: GemsFlowImportPlan[] = [];
  render(
    <GemsFlowReview
      data={data}
      accountId="account"
      library={[]}
      onImport={plan => submitted.push(plan)}
      onBack={() => {}}
    />
  );
  await user.type(screen.getByRole('searchbox'), 'blue');
  await user.click(screen.getByRole('button', { name: 'Clear 2 matches' }));
  expect(screen.getByText('1 session (1 hr 15 min)')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Import 1 kit' }));
  expect(submitted[0].create.map(kit => kit.title)).toEqual(['Sunrise']);
});
