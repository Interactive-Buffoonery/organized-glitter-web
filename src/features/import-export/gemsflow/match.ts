import { matchLibraryKits, type LibraryMatchFields } from '@/utils/csv/csvImport';

import { sha256Bytes } from '../archive/v3/canonical';
import type { GemsFlowKit } from './reader';

// Restore receipts are scoped by account, backup and item. Keep this namespace across exports.
const GEMSFLOW_BACKUP_ID = '6045938d-d146-43d8-a60d-d1b9541bbcbe';

/** The record id an archive restore gives a GemsFlow item in this account. */
export function restoredProjectId(accountId: string, itemId: string) {
  // Keep in sync with deterministicId in archive_restore_v3.pb.js.
  return sha256Bytes(
    new TextEncoder().encode([accountId, GEMSFLOW_BACKUP_ID, itemId].join('\0'))
  ).slice(0, 15);
}

export type GemsFlowLibraryKit = LibraryMatchFields & { id: string };

export interface GemsFlowKitMatch {
  kit: GemsFlowKit;
  /** `imported`: the restored id exists. `match`: same kit by title, company and details. */
  kind: 'new' | 'match' | 'imported';
  libraryId?: string;
}

/**
 * Sorts kits into new, likely matches and already imported. A restored id
 * wins; other kits go through the CSV importer's title and company matcher.
 */
export function matchGemsFlowKits(
  kits: readonly GemsFlowKit[],
  accountId: string,
  library: readonly GemsFlowLibraryKit[]
): GemsFlowKitMatch[] {
  const available = new Map(library.map(kit => [kit.id, kit]));
  const results = kits.map<GemsFlowKitMatch>(kit => {
    const id = restoredProjectId(accountId, kit.itemId);
    if (!available.delete(id)) return { kit, kind: 'new', libraryId: undefined };
    return { kit, kind: 'imported', libraryId: id };
  });
  const remaining = results.filter(result => result.kind === 'new');
  const matches = matchLibraryKits(
    remaining.map(result => result.kit),
    [...available.values()]
  );
  remaining.forEach((result, index) => {
    const match = matches[index];
    if (match) Object.assign(result, { kind: 'match', libraryId: match.id });
  });
  return results;
}
