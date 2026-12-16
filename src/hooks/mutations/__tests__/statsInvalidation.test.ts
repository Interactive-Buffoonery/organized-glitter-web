import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { invalidateStatsQueries } from '../statsInvalidation';

it.each(['diamond', 'coloring'] as const)('refreshes affected Stats after a %s edit', craft => {
  const client = new QueryClient();
  const kits = queryKeys.stats.completedKitsInMonth('owner', 2026, 10);
  const pages = queryKeys.stats.completedPagesInMonth('owner', 2026, 10);
  const spending = queryKeys.stats.kitReport('owner', 'Spending', 'UTC');
  const time = queryKeys.stats.kitReport('owner', 'Time logged', 'UTC');
  client.setQueryData(spending, []);
  client.setQueryData(time, []);
  client.setQueryData(kits, []);
  client.setQueryData(pages, []);

  invalidateStatsQueries(client, craft);

  expect(client.getQueryState(kits)?.isInvalidated).toBe(craft === 'diamond');
  expect(client.getQueryState(pages)?.isInvalidated).toBe(craft === 'coloring');
  expect(client.getQueryState(spending)?.isInvalidated).toBe(craft === 'diamond');
  expect(client.getQueryState(time)?.isInvalidated).toBe(craft === 'diamond');
  client.clear();
});
