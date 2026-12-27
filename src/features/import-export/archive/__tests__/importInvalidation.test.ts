import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { invalidateImportExportQueries } from '../importInvalidation';

describe('invalidateImportExportQueries', () => {
  it('drops the old revision of a closed kit after importing its cover', async () => {
    const queryClient = new QueryClient();
    const changed = queryKeys.projects.detail('changed');
    const other = queryKeys.projects.detail('other');
    queryClient.setQueryData(changed, { revision: 3 });
    queryClient.setQueryData(other, { revision: 7 });

    await invalidateImportExportQueries(queryClient, ['changed']);

    expect(queryClient.getQueryData(changed)).toBeUndefined();
    expect(queryClient.getQueryData(other)).toStrictEqual({ revision: 7 });
  });

  it('refreshes medium usage counts after an import', async () => {
    const queryClient = new QueryClient();
    const usageKey = queryKeys.coloring.mediums.usage('user-1');
    queryClient.setQueryData(usageKey, { gel: 3 });
    await invalidateImportExportQueries(queryClient);
    expect(queryClient.getQueryState(usageKey)?.isInvalidated).toBe(true);
  });
});
