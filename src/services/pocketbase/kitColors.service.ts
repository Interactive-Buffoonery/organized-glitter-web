import { ClientResponseError } from 'pocketbase';
import { pb } from '@/lib/pocketbase';
import { betaFeature } from '@/lib/releaseFeatures';
import { Collections, type KitColorsResponse } from '@/types/pocketbase.types';

export type ChartFields = Pick<
  KitColorsResponse,
  | 'catalog'
  | 'code'
  | 'name'
  | 'symbol'
  | 'drill_type'
  | 'bags_required'
  | 'bags_short'
  | 'color_problem'
>;

function records(user: string) {
  if (
    !betaFeature('og-kit-colors') ||
    !user ||
    !pb.authStore.isValid ||
    pb.authStore.record?.id !== user
  )
    throw new Error('Color chart unavailable');
  return pb.collection<KitColorsResponse>(Collections.KitColors);
}
export function listKitColors(user: string, project: string, signal: AbortSignal) {
  return records(user).getFullList({
    filter: pb.filter('user = {:user} && project = {:project}', { user, project }),
    signal,
    requestKey: null,
  });
}
export function saveKitColor(user: string, project: string, fields: ChartFields, id?: string) {
  const store = records(user);
  return id ? store.update(id, fields) : store.create({ ...fields, user, project });
}

export async function deleteKitColor(user: string, row: KitColorsResponse) {
  try {
    const current = await records(user).getOne(row.id);
    if (current.project !== row.project || current.updated !== row.updated) return false;
    await records(user).delete(row.id);
  } catch (error) {
    if (!(error instanceof ClientResponseError && error.status === 404)) throw error;
  }
  return true;
}
