import { matchLibraryKits, type LibraryMatchFields } from '@/utils/csv/csvImport';

import { sha256Bytes } from '../archive/v3/canonical';
import type {
  GemsFlowExport,
  GemsFlowKit,
  GemsFlowDrillStock,
  GemsFlowCustomColor,
} from './reader';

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
  Partial<Record<FillField, unknown>> & {
    id: string;
    /** Account-scoped receipt for a previous fill of an existing kit. */
    gemsFlowItemIds?: string[];
    hasCover?: boolean;
    hasTimeEntries?: boolean;
    hasKitColors?: boolean;
  };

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
  const linked = new Map<string, string>();
  for (const item of library) {
    for (const source of item.gemsFlowItemIds ?? []) linked.set(source, item.id);
  }
  const results = kits.map<GemsFlowKitMatch>(kit => {
    const restored = restoredProjectId(accountId, kit.itemId);
    const id = available.has(restored) ? restored : linked.get(kit.itemId);
    if (!id) return { kit, kind: 'new', libraryId: undefined };
    available.delete(id);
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

/** The most one kit can bring in. Keep in sync with pb_hooks/gemsflow.js. */
const KIT_LIMITS = { kitColors: 1000, timeEntries: 1000, photos: 100, tags: 100 };

function isTooLarge(fields: GemsFlowFill, related?: Related) {
  const rows = { tags: fields.tags, ...related };
  return (Object.keys(KIT_LIMITS) as (keyof typeof KIT_LIMITS)[]).some(
    key => (rows[key]?.length ?? 0) > KIT_LIMITS[key]
  );
}

/** `fill` is only for matches. An imported kit is always skipped. */
export type GemsFlowChoice = 'fill' | 'skip' | 'new';

type Related = Pick<GemsFlowExport, 'photos' | 'timeEntries' | 'kitColors'>;

function groupRelated(records: Related) {
  const groups = new Map<string, Related>();
  function group(id: string) {
    let value = groups.get(id);
    if (!value) {
      value = { photos: [], timeEntries: [], kitColors: [] };
      groups.set(id, value);
    }
    return value;
  }
  for (const photo of records.photos) group(photo.kitItemId).photos.push(photo);
  for (const entry of records.timeEntries) group(entry.kitItemId).timeEntries.push(entry);
  for (const color of records.kitColors) group(color.kitItemId).kitColors.push(color);
  return groups;
}

/** Unknown occupancy is not evidence of an empty cover, log or chart. */
function relatedForMatch(records: Related, target: GemsFlowLibraryKit): Related {
  return {
    photos: records.photos.filter(photo => photo.kind === 'progress' || target.hasCover === false),
    timeEntries: target.hasTimeEntries === false ? records.timeEntries : [],
    kitColors: target.hasKitColors === false ? records.kitColors : [],
  };
}

export interface GemsFlowImportPlan {
  counts: Record<GemsFlowKitMatch['kind'], number>;
  create: GemsFlowKit[];
  /** Only records for selected kits, keyed by the source kit item id. */
  related: Map<string, Related>;
  /** Matches with fields or related records to add. */
  fill: { kit: GemsFlowKit; libraryId: string; patch: GemsFlowFill }[];
  lists?: (GemsFlowDrillStock | GemsFlowCustomColor)[];
  /** Chosen kits left out because they are over a limit. Set only when there are some. */
  tooLarge?: GemsFlowKit[];
  canImport: boolean;
}

/**
 * Turns the review into work. Defaults: new kits are created, matches fill
 * blanks. Choices are keyed by kit `itemId`.
 */
export function planGemsFlowImport(
  matches: readonly GemsFlowKitMatch[],
  library: readonly GemsFlowLibraryKit[],
  choices: ReadonlyMap<string, GemsFlowChoice> = new Map(),
  records?: Related
): GemsFlowImportPlan {
  const byId = new Map(library.map(kit => [kit.id, kit]));
  const groups = records && groupRelated(records);
  const plan: GemsFlowImportPlan = {
    counts: { new: 0, match: 0, imported: 0 },
    create: [],
    related: new Map(),
    fill: [],
    canImport: false,
  };
  for (const { kit, kind, libraryId } of matches) {
    plan.counts[kind]++;
    if (kind === 'imported') continue;
    const choice = choices.get(kit.itemId) ?? (kind === 'match' ? 'fill' : 'new');
    if (choice === 'skip') continue;
    const group = groups?.get(kit.itemId);
    if (kind === 'new' || choice === 'new') {
      if (isTooLarge(kit, group)) {
        (plan.tooLarge ??= []).push(kit);
        continue;
      }
      plan.create.push(kit);
      if (group) plan.related.set(kit.itemId, group);
      continue;
    }
    const target = libraryId && byId.get(libraryId);
    if (!target) continue;
    const patch = blanksToFill(kit, target);
    const additions = group && relatedForMatch(group, target);
    if (isTooLarge(patch, additions)) {
      (plan.tooLarge ??= []).push(kit);
      continue;
    }
    if (additions?.photos.length || additions?.timeEntries.length || additions?.kitColors.length)
      plan.related.set(kit.itemId, additions);
    if (Object.keys(patch).length || plan.related.has(kit.itemId))
      plan.fill.push({ kit, libraryId: target.id, patch });
  }
  plan.canImport = plan.create.length + plan.fill.length > 0;
  return plan;
}
