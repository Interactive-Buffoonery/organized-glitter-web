import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { invalidateImportExportQueries } from '../importInvalidation';

describe('invalidateImportExportQueries', () => {
  it('refreshes medium usage counts after an import', async () => {
    const queryClient = new QueryClient();
    const usageKey = queryKeys.coloring.mediums.usage('user-1');
    queryClient.setQueryData(usageKey, { gel: 3 });
    await invalidateImportExportQueries(queryClient);
    expect(queryClient.getQueryState(usageKey)?.isInvalidated).toBe(true);
  });
});
