import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { invalidateStatsQueries } from '../statsInvalidation';

it.each(['diamond', 'coloring'] as const)('refreshes monthly finishes after a %s edit', craft => {
  const client = new QueryClient();
  const kits = queryKeys.stats.completedKitsInMonth('owner', 2026, 10);
  const pages = queryKeys.stats.completedPagesInMonth('owner', 2026, 10);
  client.setQueryData(kits, []);
  client.setQueryData(pages, []);

  invalidateStatsQueries(client, craft);

  expect(client.getQueryState(kits)?.isInvalidated).toBe(craft === 'diamond');
  expect(client.getQueryState(pages)?.isInvalidated).toBe(craft === 'coloring');
  client.clear();
});
