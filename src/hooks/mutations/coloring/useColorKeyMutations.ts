import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { colorKeysKey } from '@/hooks/queries/coloring/useColorKeys';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { getCurrentUserId } from '@/services/auth';
import { normalizeError } from '@/services/errors';
import {
  ColorKeysService,
  type ColorKey,
  type ColorKeyInput,
  type SymbolRequestInput,
} from '@/services/pocketbase/colorKeys.service';
import { createLogger } from '@/utils/logger';

const logger = createLogger('ColorKeyMutations');

const byStripOrder = (a: ColorKey, b: ColorKey) =>
  a.position - b.position || a.created.localeCompare(b.created);

const historyFields = ['code', 'color_name', 'swatch'] as const;

function settle(
  client: QueryClient,
  userId: string,
  pageId: string,
  { update, history }: { update?: (rows: ColorKey[]) => ColorKey[]; history?: boolean } = {}
) {
  if (getCurrentUserId() !== userId) return;
  const key = colorKeysKey(userId, pageId);
  if (update) client.setQueryData<ColorKey[]>(key, rows => update(rows ?? []).sort(byStripOrder));
  void Promise.all([
    client.invalidateQueries({ queryKey: key }),
    history && client.invalidateQueries({ queryKey: queryKeys.coloring.colorKeys.history(userId) }),
  ]).catch(() => logger.warn('Color key saved; cache refresh failed.'));
}

export function useCreateColorKey(pageId: string, userId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { label: 'color_key_create' },
    mutationFn: (input: ColorKeyInput) => ColorKeysService.create(pageId, userId, input),
    onSuccess: created =>
      settle(client, userId, pageId, {
        update: rows => [...rows.filter(row => row.id !== created.id), created],
        history: true,
      }),
    retry: false,
  });
}

export function useUpdateColorKey(pageId: string, userId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { label: 'color_key_update' },
    mutationFn: ({ id, input }: { id: string; input: Partial<ColorKeyInput> }) =>
      ColorKeysService.update(id, userId, input),
    onSuccess: saved => {
      const before = client
        .getQueryData<ColorKey[]>(colorKeysKey(userId, pageId))
        ?.find(row => row.id === saved.id);
      settle(client, userId, pageId, {
        update: rows => rows.map(row => (row.id === saved.id ? saved : row)),
        history: !before || historyFields.some(field => before[field] !== saved[field]),
      });
    },
    onError: () => settle(client, userId, pageId),
    retry: false,
  });
}

export function useDeleteColorKey(pageId: string, userId: string) {
  const client = useQueryClient();
  const key = colorKeysKey(userId, pageId);
  return useMutation({
    meta: { label: 'color_key_delete' },
    mutationFn: (id: string) => ColorKeysService.remove(id, userId),
    onMutate: async id => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<ColorKey[]>(key);
      client.setQueryData<ColorKey[]>(key, rows => rows?.filter(row => row.id !== id));
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
    },
    onSettled: () => settle(client, userId, pageId, { history: true }),
    retry: false,
  });
}

/** A dropped connection or gateway error can hide a save that reached the server. */
const mayHaveSaved = (result: PromiseSettledResult<ColorKey>) => {
  if (result.status === 'fulfilled') return true;
  const { status } = normalizeError(result.reason, 'Color key reorder');
  return status === 0 || (status !== undefined && status >= 500);
};

/**
 * Saves `ordered` as positions 0 to n-1, one PATCH per row that moved, all sent together.
 * Restores moved rows on failure where possible, then refetches the server order.
 */
export function useReorderColorKeys(pageId: string, userId: string) {
  const client = useQueryClient();
  const key = colorKeysKey(userId, pageId);
  return useMutation({
    meta: { label: 'color_key_reorder' },
    mutationFn: async (ordered: ColorKey[]) => {
      const moved = ordered.flatMap((row, position) =>
        row.position === position ? [] : [{ row, position }]
      );
      const results = await Promise.allSettled(
        moved.map(({ row, position }) => ColorKeysService.update(row.id, userId, { position }))
      );
      const failed = results.find(result => result.status === 'rejected');
      if (failed) {
        // ponytail: best effort; onError refetches, so a failed revert still shows the server order.
        await Promise.allSettled(
          moved.flatMap(({ row }, index) =>
            mayHaveSaved(results[index])
              ? [ColorKeysService.update(row.id, userId, { position: row.position })]
              : []
          )
        );
        throw failed.reason;
      }
      return results.flatMap(result => (result.status === 'fulfilled' ? [result.value] : []));
    },
    onMutate: async ordered => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<ColorKey[]>(key);
      client.setQueryData<ColorKey[]>(
        key,
        ordered.map((row, position) => ({ ...row, position }))
      );
      return { previous };
    },
    onSuccess: saved => {
      const savedById = new Map(saved.map(row => [row.id, row]));
      settle(client, userId, pageId, {
        update: rows => rows.map(row => savedById.get(row.id) ?? row),
      });
    },
    onError: (_error, _ordered, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
      settle(client, userId, pageId);
    },
    retry: false,
  });
}

export function useSetupColorKeys(pageId: string, userId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { label: 'color_key_setup' },
    mutationFn: (symbols: string[]) => ColorKeysService.setup(pageId, userId, symbols),
    onSuccess: created => settle(client, userId, pageId, { update: () => created }),
    onError: () => settle(client, userId, pageId),
    retry: false,
  });
}

// ponytail: no invalidation; nothing cached lists requests, and the r: row it may add refreshes its own page.
export function useCreateSymbolRequest(userId: string) {
  return useMutation({
    meta: { label: 'symbol_request_create' },
    mutationFn: (input: SymbolRequestInput) => ColorKeysService.createRequest(userId, input),
    retry: false,
  });
}
