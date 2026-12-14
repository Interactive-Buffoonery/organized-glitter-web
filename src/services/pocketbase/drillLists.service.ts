import { pb } from '@/lib/pocketbase';
import { drillLists, type DrillCollection } from '@/lib/drillLists';
import type { CustomColorsResponse, SpareDrillsResponse } from '@/types/pocketbase.types';

export type DrillRow = CustomColorsResponse | SpareDrillsResponse;
export type ColorValues =
  | Pick<CustomColorsResponse, 'name' | 'code' | 'hex'>
  | Pick<
      SpareDrillsResponse,
      | 'name'
      | 'code'
      | 'catalog'
      | 'round'
      | 'square'
      | 'special'
      | 'crystal_round'
      | 'crystal_square'
      | 'crystal_special'
    >;

function records(accountId: string, collection: DrillCollection) {
  if (
    !accountId ||
    !pb.authStore.isValid ||
    pb.authStore.record?.id !== accountId ||
    !drillLists.some(list => list.collection === collection)
  )
    throw new Error('List unavailable');
  return pb.collection<DrillRow>(collection);
}
export function listColors(accountId: string, collection: DrillCollection) {
  return records(accountId, collection).getFullList({
    filter: pb.filter('user = {:accountId}', { accountId }),
    sort: 'code,id',
    requestKey: null,
  });
}
export function saveColor(
  accountId: string,
  collection: DrillCollection,
  values: ColorValues,
  id?: string
) {
  const store = records(accountId, collection);
  return id ? store.update(id, values) : store.create({ ...values, user: accountId });
}
export function deleteColor(accountId: string, collection: DrillCollection, id: string) {
  return records(accountId, collection).delete(id);
}
