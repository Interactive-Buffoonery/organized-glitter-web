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

/** Kit fields a match may fill. Status and title always stay as the library has them. */
const FILL_FIELDS = [
  'outcome',
  'tags',
  'drillShape',
  'drillCoverage',
  'width',
  'height',
  'colorCount',
  'totalDiamonds',
  'artist',
  'company',
  'sourceUrl',
  'price',
  'shippingCost',
  'tax',
  'totalCost',
  'currency',
  'rating',
  'datePurchased',
  'dateReceived',
  'dateStarted',
  'dateCompleted',
  'dateAbandoned',
  'notes',
] as const satisfies readonly (keyof GemsFlowKit)[];
type FillField = (typeof FILL_FIELDS)[number];
const MONEY_AMOUNTS = ['price', 'shippingCost', 'tax', 'totalCost'] as const;

/**
 * A library kit in app terms. Pass a blank amount (`*_has_value` false) as
 * undefined; an unrated kit may be 0, as PocketBase stores it.
 */
export type GemsFlowLibraryKit = LibraryMatchFields &
  Partial<Record<FillField, unknown>> & { id: string };

export type GemsFlowFill = Partial<Pick<GemsFlowKit, FillField>>;

/** Blank is not zero: 0 is a real amount, but a 0 rating means unrated. */
const isBlank = (field: FillField, value: unknown) =>
  value == null ||
  (typeof value === 'string' && !value.trim()) ||
  (Array.isArray(value) && value.length === 0) ||
  (field === 'rating' && value === 0);

/**
 * The GemsFlow values that would fill blanks on a matched library kit. Never
 * overwrites a value. Money stays in one currency: no amounts fill across
 * different currencies, and a currency never relabels amounts already there.
 */
export function blanksToFill(kit: GemsFlowKit, library: GemsFlowLibraryKit): GemsFlowFill {
  const libraryCurrency = isBlank('currency', library.currency) ? undefined : library.currency;
  const otherCurrency = Boolean(
    kit.currency && libraryCurrency && kit.currency !== libraryCurrency
  );
  const hasAmount = MONEY_AMOUNTS.some(field => !isBlank(field, library[field]));
  const patch: Record<string, unknown> = {};
  for (const field of FILL_FIELDS) {
    const money = field === 'currency' || (MONEY_AMOUNTS as readonly string[]).includes(field);
    if (money && otherCurrency) continue;
    if (field === 'currency' && hasAmount) continue;
    if (isBlank(field, library[field]) && !isBlank(field, kit[field])) patch[field] = kit[field];
  }
  return patch as GemsFlowFill;
}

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

/** `fill` is only for matches. An imported kit is always skipped. */
export type GemsFlowChoice = 'fill' | 'skip' | 'new';

export interface GemsFlowImportPlan {
  counts: Record<GemsFlowKitMatch['kind'], number>;
  create: GemsFlowKit[];
  /** Matches with at least one blank to fill. */
  fill: { kit: GemsFlowKit; libraryId: string; patch: GemsFlowFill }[];
  canImport: boolean;
}

/**
 * Turns the review into work. Defaults: new kits are created, matches fill
 * blanks. Choices are keyed by kit `itemId`.
 */
export function planGemsFlowImport(
  matches: readonly GemsFlowKitMatch[],
  library: readonly GemsFlowLibraryKit[],
  choices: ReadonlyMap<string, GemsFlowChoice> = new Map()
): GemsFlowImportPlan {
  const byId = new Map(library.map(kit => [kit.id, kit]));
  const plan: GemsFlowImportPlan = {
    counts: { new: 0, match: 0, imported: 0 },
    create: [],
    fill: [],
    canImport: false,
  };
  for (const { kit, kind, libraryId } of matches) {
    plan.counts[kind]++;
    if (kind === 'imported') continue;
    const choice = choices.get(kit.itemId) ?? (kind === 'match' ? 'fill' : 'new');
    if (choice === 'skip') continue;
    const target =
      kind === 'match' && choice === 'fill' && libraryId ? byId.get(libraryId) : undefined;
    if (!target) {
      plan.create.push(kit);
      continue;
    }
    const patch = blanksToFill(kit, target);
    if (Object.keys(patch).length) plan.fill.push({ kit, libraryId: target.id, patch });
  }
  plan.canImport = plan.create.length + plan.fill.length > 0;
  return plan;
}
