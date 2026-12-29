import JSZip from 'jszip';
import Papa from 'papaparse';

import {
  assertArchiveCentralDirectoryLimits,
  assertArchiveZipMetadataLimits,
  MAX_ARCHIVE_ENTRY_BYTES,
} from '../archive/archiveImportLimits';
import { readBoundedBlob } from '../archive/archiveZipRead';
import { sha256Bytes } from '../archive/v3/canonical';
import { IMPORT_EXPORT_ARCHIVE_MAX_SIZE_BYTES } from '../importExportFileLimits';

export const GEMSFLOW_MAX_ZIP_BYTES = IMPORT_EXPORT_ARCHIVE_MAX_SIZE_BYTES;

export type GemsFlowReadError = 'wrong_type' | 'not_gemsflow' | 'empty_export' | 'too_large';
export type GemsFlowReadResult =
  { ok: true; export: GemsFlowExport } | { ok: false; error: GemsFlowReadError };

export type GemsFlowKitStatus =
  'wishlist' | 'purchased' | 'stash' | 'progress' | 'onhold' | 'completed' | 'archived';

/** `itemId` values are derived from the export's own ids, so a repeat read yields the same ids. */
export interface GemsFlowKit {
  itemId: string;
  sourceId: string;
  title: string;
  status: GemsFlowKitStatus;
  outcome?: 'kept' | 'gifted';
  tags: string[];
  drillShape?: 'round' | 'square';
  drillCoverage?: 'full' | 'partial';
  /** Centimeters. */
  width?: number;
  height?: number;
  colorCount?: number;
  totalDiamonds?: number;
  artist?: string;
  company?: string;
  sourceUrl?: string;
  /** Money: undefined means blank in the export, 0 is a real zero. */
  price?: number;
  shippingCost?: number;
  tax?: number;
  totalCost?: number;
  currency?: string;
  rating?: number;
  datePurchased?: string;
  dateReceived?: string;
  dateStarted?: string;
  dateCompleted?: string;
  dateAbandoned?: string;
  notes: string;
}

export interface GemsFlowTag {
  itemId: string;
  sourceId?: string;
  label: string;
  color?: string;
  description?: string;
  position?: number;
}

/** An undated entry (no startedAt) carries logged hours that no session explains. */
export interface GemsFlowTimeEntry {
  itemId: string;
  kitItemId: string;
  minutes: number;
  startedAt?: string;
  endedAt?: string;
}

export interface GemsFlowPhoto {
  itemId: string;
  kitItemId: string;
  kind: 'cover' | 'progress';
  /** Entry path inside the ZIP. */
  path: string;
  title?: string;
  date?: string;
}

export interface GemsFlowKitColor {
  itemId: string;
  kitItemId: string;
  code: string;
  name?: string;
  catalog?: string;
  drillType?: string;
  bagsRequired?: number;
  bagsShort?: number;
  problem?: string;
  addedToSpares?: boolean;
}

export interface GemsFlowDrillStock {
  itemId: string;
  code: string;
  name?: string;
  catalog: string;
  round: number;
  square: number;
  special: number;
  crystalRound: number;
  crystalSquare: number;
  crystalSpecial: number;
}

export interface GemsFlowCustomColor {
  itemId: string;
  code: string;
  name?: string;
  /** `#RRGGBB`. */
  hex?: string;
}

export type GemsFlowWarningCode =
  | 'unreadable_file'
  | 'missing_column'
  | 'invalid_row'
  | 'duplicate_row'
  | 'unknown_project'
  | 'unknown_status'
  | 'unknown_unit'
  | 'invalid_date'
  | 'invalid_number'
  | 'invalid_hex'
  | 'zero_minutes'
  | 'work_log_mismatch'
  | 'extra_cover'
  | 'missing_photo';

export interface GemsFlowWarning {
  code: GemsFlowWarningCode;
  file: string;
  /** Row as a spreadsheet shows it: the header is row 1, and a record with line breaks in a field is still one row. */
  row?: number;
  column?: string;
}

export interface GemsFlowExport {
  kits: GemsFlowKit[];
  tags: GemsFlowTag[];
  timeEntries: GemsFlowTimeEntry[];
  photos: GemsFlowPhoto[];
  kitColors: GemsFlowKitColor[];
  drillStock: GemsFlowDrillStock[];
  customColors: GemsFlowCustomColor[];
  warnings: GemsFlowWarning[];
}

export interface GemsFlowReadOptions {
  /** IANA zone for work log times when the JSON has no exact instants. Defaults to the browser's. */
  timeZone?: string;
}

const STATUSES = new Map<string, [GemsFlowKitStatus, GemsFlowKit['outcome']?]>([
  ['Completed - Kept', ['completed', 'kept']],
  ['Completed - Gifted', ['completed', 'gifted']],
  ['Received, Not Started', ['stash']],
  ['Wish List', ['wishlist']],
  ['On Hold', ['onhold']],
  ['Started', ['progress']],
  ['Not Received', ['purchased']],
]);
const INCH_UNITS = new Set(['in', 'in.', 'inch', 'inches', '"']);
const PHOTO_EXTENSION = /\.(jpe?g|png|webp)$/i;

type Row = Record<string, string>;
const hash = (value: string) => sha256Bytes(new TextEncoder().encode(value));
const idOf = (prefix: string, ...parts: string[]) =>
  prefix + '-' + hash(parts.length === 1 ? parts[0] : JSON.stringify(parts));
export const gemsFlowKitItemId = (projectId: string) => idOf('kit', projectId);

class Reader {
  warnings: GemsFlowWarning[] = [];
  constructor(readonly zip: JSZip) {}

  warn(code: GemsFlowWarningCode, file: string, row?: number, column?: string) {
    this.warnings.push({ code, file, ...(row ? { row } : {}), ...(column ? { column } : {}) });
  }

  async bytes(name: string) {
    const entry = this.zip.file(name);
    if (!entry) return undefined;
    const blob = await readBoundedBlob(
      entry,
      MAX_ARCHIVE_ENTRY_BYTES,
      { expandedBytes: 0 },
      MAX_ARCHIVE_ENTRY_BYTES
    );
    return new Uint8Array(await blob.arrayBuffer());
  }

  /** Rows with their spreadsheet row number, or undefined when the file is absent or lacks a required column. */
  async csv(name: string, required: string[]) {
    const bytes = await this.bytes(name);
    if (!bytes) return undefined;
    let text: string;
    try {
      const encoding =
        bytes[0] === 0xff && bytes[1] === 0xfe
          ? 'utf-16le'
          : bytes[0] === 0xfe && bytes[1] === 0xff
            ? 'utf-16be'
            : 'utf-8';
      text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      this.warn('unreadable_file', name);
      return undefined;
    }
    // Papa detects CRLF, LF and CR-only row endings; a bare LF inside quotes stays in the field.
    const parsed = Papa.parse<Row>(text, {
      header: true,
      delimiter: ',',
      transformHeader: header => header.trim(),
    });
    const fields = parsed.meta.fields ?? [];
    const missing = required.find(column => !fields.includes(column));
    if (missing) {
      this.warn('missing_column', name, undefined, missing);
      return undefined;
    }
    const badRows = new Set(parsed.errors.map(error => error.row));
    return parsed.data.flatMap((row, index) => {
      if (Object.values(row).every(value => !String(value).trim())) return [];
      const line = index + 2;
      if (!badRows.has(index)) return [{ row, line }];
      this.warn('invalid_row', name, line);
      return [];
    });
  }

  date(value: string | undefined, file: string, line: number, column: string) {
    const text = clean(value);
    if (!text) return undefined;
    if (isCalendarDate(text)) return text;
    this.warn('invalid_date', file, line, column);
    return undefined;
  }

  number(value: string | undefined, file: string, line: number, column: string, places?: number) {
    const text = clean(value);
    if (!text) return undefined;
    const pattern =
      places === undefined ? /^\d+(\.\d+)?$/ : new RegExp(`^\\d+(\\.\\d{1,${places}})?$`);
    if (pattern.test(text)) return Number(text);
    this.warn('invalid_number', file, line, column);
    return undefined;
  }
}

/** The literal text `null` means empty in GemsFlow text columns. */
function clean(value?: string) {
  const text = value?.trim();
  return text && text !== 'null' ? text : undefined;
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** `YYYY-MM-DD HH:MM` on the wall clock of `timeZone`, as a UTC ISO string. */
function wallClockToIso(value: string, timeZone: string) {
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})$/.exec(value.trim());
  if (!match || !isCalendarDate(match[1]) || Number(match[2]) > 23 || Number(match[3]) > 59)
    return undefined;
  const [year, month, day] = match[1].split('-').map(Number);
  const asUtc = Date.UTC(year, month - 1, day, Number(match[2]), Number(match[3]));
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });
  const offsetAt = (instant: number) => {
    const parts = format.formatToParts(new Date(instant));
    const get = (type: string) => Number(parts.find(part => part.type === type)?.value);
    return (
      Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - instant
    );
  };
  // Two passes settle the offset next to a daylight saving change.
  let instant = asUtc - offsetAt(asUtc);
  instant = asUtc - offsetAt(instant);
  return new Date(instant).toISOString();
}

function normalizeHex(value?: string) {
  const hex = clean(value)?.replace(/^#/, '');
  if (!hex) return { hex: undefined, isValid: true };
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return { hex: undefined, isValid: false };
  const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex;
  return { hex: '#' + full.toUpperCase(), isValid: true };
}

function parseYesNo(value?: string) {
  const text = clean(value)?.toLowerCase();
  if (text === 'yes' || text === 'true') return true;
  if (text === 'no' || text === 'false') return false;
  return undefined;
}

type CollectionJson = {
  projectTags: Map<string, string[]>;
  workLogs: Map<string, { recordId: string; timeStarted: number; timeEnded: number }[]>;
  tags: { id?: string; label: string; color?: string; description?: string; position?: number }[];
};

async function readCollectionJson(reader: Reader): Promise<CollectionJson | undefined> {
  const bytes = await reader.bytes('gemsflow_collection.json');
  if (!bytes) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
  const record = data as { format?: unknown; projects?: unknown; tags?: unknown };
  if (record?.format !== 'gemsflow-collection') return undefined;
  const tagIds = new Map<string, string[]>();
  const workLogs: CollectionJson['workLogs'] = new Map();
  for (const project of Array.isArray(record.projects) ? record.projects : []) {
    const id = project?.id ?? project?.projectId;
    if (id !== undefined && Array.isArray(project?.tags) && project.tags.length) {
      tagIds.set(String(id), project.tags);
    }
    const logs = (Array.isArray(project?.workLogRecords) ? project.workLogRecords : []).filter(
      (log: { timeStarted?: unknown; timeEnded?: unknown }) =>
        Number.isFinite(log?.timeStarted) && Number.isFinite(log?.timeEnded)
    );
    if (id !== undefined && logs.length) workLogs.set(String(id), logs);
  }
  const tags: CollectionJson['tags'] = (Array.isArray(record.tags) ? record.tags : [])
    .filter((tag: { label?: unknown }) => typeof tag?.label === 'string' && tag.label.trim())
    .map((tag: Record<string, unknown>) => ({
      id: tag.id === undefined ? undefined : String(tag.id),
      label: String(tag.label).trim(),
      color: typeof tag.color === 'string' && tag.color ? tag.color : undefined,
      description:
        typeof tag.description === 'string' && tag.description ? tag.description : undefined,
      position: typeof tag.position === 'number' ? tag.position : undefined,
    }));
  const labels = new Map(tags.map(tag => [tag.id, tag.label]));
  const projectTags = new Map<string, string[]>();
  for (const [id, ids] of tagIds) {
    const names = ids.map(tagId => labels.get(String(tagId)));
    if (names.every((name): name is string => name !== undefined)) projectTags.set(id, names);
  }
  return { workLogs, tags, projectTags };
}

export async function openZip(file: Blob): Promise<JSZip | 'too_large' | 'wrong_type'> {
  if (file.size > GEMSFLOW_MAX_ZIP_BYTES) return 'too_large';
  try {
    await assertArchiveCentralDirectoryLimits(file);
    const zip = await JSZip.loadAsync(file);
    assertArchiveZipMetadataLimits(zip);
    return zip;
  } catch (error) {
    return error instanceof Error && /too large|too many|compression ratio/i.test(error.message)
      ? 'too_large'
      : 'wrong_type';
  }
}

/**
 * Reads a GemsFlow collection export. CSVs are the source of truth; the JSON
 * file supplies exact work log instants and tag details. Photo bytes are not
 * read: photos carry their ZIP entry path.
 */
export async function readGemsFlowExport(
  archive: Blob,
  options: GemsFlowReadOptions = {}
): Promise<GemsFlowReadResult> {
  const zip = await openZip(archive);
  if (typeof zip === 'string') return { ok: false, error: zip };
  const reader = new Reader(zip);
  const timeZone = options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const collection = await readCollectionJson(reader);
  const projectRows = await reader.csv('projects.csv', ['Project ID', 'Project Name', 'Status']);
  if (!projectRows && !collection) return { ok: false, error: 'not_gemsflow' };

  const result: GemsFlowExport = {
    kits: [],
    tags: [],
    timeEntries: [],
    photos: [],
    kitColors: [],
    drillStock: [],
    customColors: [],
    warnings: reader.warnings,
  };

  const kitsById = new Map<string, GemsFlowKit>();
  const loggedMinutes = new Map<string, number>();
  const file = 'projects.csv';
  for (const { row, line } of projectRows ?? []) {
    const sourceId = row['Project ID'];
    const title = clean(row['Project Name']);
    if (!sourceId?.trim() || !title) {
      reader.warn('invalid_row', file, line);
      continue;
    }
    if (kitsById.has(sourceId)) {
      reader.warn('duplicate_row', file, line, 'Project ID');
      continue;
    }
    const noteLines = [clean(row.Notes)];
    let mapped = STATUSES.get(row.Status?.trim());
    if (!mapped) {
      reader.warn('unknown_status', file, line, 'Status');
      mapped = [parseYesNo(row.Wishlist) ? 'wishlist' : 'stash'];
    }
    const drillType = clean(row['Drill Type']);
    const drillShape = drillType?.toLowerCase();
    if (drillType && drillShape !== 'round' && drillShape !== 'square')
      noteLines.push(`Drill type: ${drillType}`);
    const coverage = clean(row['Full or Partial'])?.toLowerCase();

    const unit = clean(row.Unit)?.toLowerCase();
    const isInches = unit !== undefined && INCH_UNITS.has(unit);
    if (unit && unit !== 'cm' && !isInches) reader.warn('unknown_unit', file, line, 'Unit');
    const length = (column: string) => {
      const value = reader.number(row[column], file, line, column);
      if (value === undefined || (unit && unit !== 'cm' && !isInches)) return undefined;
      return isInches ? Math.round(value * 2.54 * 100) / 100 : value;
    };

    const money = (column: string) => reader.number(row[column], file, line, column, 2);
    const price = money('Price');
    const shippingCost = money('Shipping Cost');
    const tax = money('Tax');
    const parts = [price, shippingCost, tax].filter((part): part is number => part !== undefined);
    const exportedTotal = money('Total Cost');
    const totalCost =
      exportedTotal ??
      (parts.length
        ? Math.round(parts.reduce((sum, part) => sum + part, 0) * 100) / 100
        : undefined);
    const currency = clean(row.Currency)?.toUpperCase();
    const soldPrice = clean(row['Sold Price']);
    if (soldPrice) noteLines.push(`Sold price: ${[soldPrice, currency].filter(Boolean).join(' ')}`);

    const rawRating = reader.number(row.Rating, file, line, 'Rating');
    const rating = rawRating ? Math.min(5, Math.max(1, Math.round(rawRating))) : undefined;

    const tags =
      collection?.projectTags.get(sourceId) ??
      (clean(row.Tags)?.split(',') ?? []).map(tag => tag.trim()).filter(Boolean);
    const dateAbandoned = reader.date(row['Date Abandoned'], file, line, 'Date Abandoned');
    let status = mapped[0];
    if (dateAbandoned) {
      status = 'archived';
      if (!tags.includes('abandoned')) tags.push('abandoned');
      noteLines.push(`Abandoned: ${dateAbandoned}`);
    }
    const count = (column: string) => reader.number(row[column], file, line, column);
    const hours = reader.number(row['Hours Logged'], file, line, 'Hours Logged');
    if (hours) loggedMinutes.set(sourceId, Math.round(hours * 60));

    const kit: GemsFlowKit = {
      itemId: gemsFlowKitItemId(sourceId),
      sourceId,
      title,
      status,
      outcome: mapped[1],
      tags,
      drillShape: drillShape === 'round' || drillShape === 'square' ? drillShape : undefined,
      drillCoverage:
        coverage === 'full drill' ? 'full' : coverage === 'partial drill' ? 'partial' : undefined,
      width: length('Width'),
      height: length('Height'),
      colorCount: count('Number of Colors'),
      totalDiamonds: count('Number of Drills'),
      artist: clean(row['Artist Name']),
      company: clean(row['Obtained From']),
      sourceUrl: clean(row['Obtained From URL']),
      price,
      shippingCost,
      tax,
      totalCost,
      currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : undefined,
      rating,
      datePurchased: reader.date(row['Date Ordered'], file, line, 'Date Ordered'),
      dateReceived: reader.date(row['Date Received'], file, line, 'Date Received'),
      dateStarted: reader.date(row['Date Started'], file, line, 'Date Started'),
      dateCompleted: reader.date(row['Date Finished'], file, line, 'Date Finished'),
      dateAbandoned,
      notes: noteLines.filter(Boolean).join('\n'),
    };
    kitsById.set(sourceId, kit);
    result.kits.push(kit);
  }

  const kitFor = (sourceId: string | undefined, name: string, line: number) => {
    const kit = sourceId === undefined ? undefined : kitsById.get(sourceId);
    if (!kit) reader.warn('unknown_project', name, line, 'Project ID');
    return kit;
  };

  const tagsByLabel = new Map<string, GemsFlowTag>();
  const addTag = (tag: Omit<GemsFlowTag, 'itemId'>) => {
    const key = tag.label.normalize('NFKC').toLowerCase();
    if (!tagsByLabel.has(key)) tagsByLabel.set(key, { itemId: idOf('tag', key), ...tag });
  };
  for (const { id, ...tag } of collection?.tags ?? []) addTag({ sourceId: id, ...tag });
  for (const kit of result.kits) for (const label of kit.tags) addTag({ label });
  result.tags = [...tagsByLabel.values()];

  await readWorkLog(reader, result, kitFor, collection, timeZone);
  const loggedByKit = new Map<string, number>();
  for (const entry of result.timeEntries)
    loggedByKit.set(entry.kitItemId, (loggedByKit.get(entry.kitItemId) ?? 0) + entry.minutes);
  for (const kit of result.kits) {
    const remainder = (loggedMinutes.get(kit.sourceId) ?? 0) - (loggedByKit.get(kit.itemId) ?? 0);
    if (remainder > 1)
      result.timeEntries.push({
        itemId: idOf('time', kit.sourceId, 'hours-logged'),
        kitItemId: kit.itemId,
        minutes: remainder,
      });
  }
  const kitOrder = new Map(result.kits.map((kit, index) => [kit.itemId, index]));
  result.timeEntries.sort((a, b) => kitOrder.get(a.kitItemId)! - kitOrder.get(b.kitItemId)!);

  await readPhotos(reader, result, kitFor);
  await readColors(reader, result, kitFor);
  if (!result.kits.length && !result.drillStock.length && !result.customColors.length)
    return { ok: false, error: 'empty_export' };
  return { ok: true, export: result };
}

type KitLookup = (
  sourceId: string | undefined,
  file: string,
  line: number
) => GemsFlowKit | undefined;

async function readWorkLog(
  reader: Reader,
  result: GemsFlowExport,
  kitFor: KitLookup,
  collection: CollectionJson | undefined,
  timeZone: string
) {
  const file = 'work_log.csv';
  const rows = await reader.csv(file, ['Project ID', 'Started At', 'Ended At', 'Minutes']);
  const byKit = new Map<GemsFlowKit, { row: Row; line: number }[]>();
  for (const entry of rows ?? []) {
    const kit = kitFor(entry.row['Project ID'], file, entry.line);
    if (kit) byKit.set(kit, [...(byKit.get(kit) ?? []), entry]);
  }
  for (const [kit, entries] of byKit) {
    const timed = entries
      .map(entry => ({
        ...entry,
        minutes: reader.number(entry.row.Minutes, file, entry.line, 'Minutes'),
      }))
      .filter(({ line, minutes }) => {
        if (minutes !== undefined && Math.round(minutes) === 0)
          reader.warn('zero_minutes', file, line, 'Minutes');
        return minutes !== undefined && Math.round(minutes) > 0;
      })
      .sort((a, b) => a.row['Started At'].localeCompare(b.row['Started At']));
    // JSON records carry no CSV row key, so pair them with the timed rows in start order.
    const instants = collection?.workLogs
      .get(kit.sourceId)
      ?.filter(log => Math.round((log.timeEnded - log.timeStarted) / 60_000) > 0)
      .sort((a, b) => a.timeStarted - b.timeStarted);
    if (instants && instants.length !== timed.length) {
      reader.warn('work_log_mismatch', 'gemsflow_collection.json');
    }
    const isPaired = instants?.length === timed.length;
    const seen = new Map<string, number>();
    timed.forEach(({ row, line, minutes }, index) => {
      const record = isPaired ? instants![index] : undefined;
      const startedAt = record
        ? new Date(record.timeStarted).toISOString()
        : wallClockToIso(row['Started At'], timeZone);
      const endedAt = record
        ? new Date(record.timeEnded).toISOString()
        : wallClockToIso(row['Ended At'], timeZone);
      if (!startedAt || !endedAt) {
        reader.warn('invalid_date', file, line, startedAt ? 'Ended At' : 'Started At');
        return;
      }
      const rowKey = JSON.stringify([row['Started At'], row['Ended At'], row.Minutes]);
      const occurrence = (seen.get(rowKey) ?? 0) + 1;
      seen.set(rowKey, occurrence);
      result.timeEntries.push({
        itemId: record
          ? idOf('time', kit.sourceId, 'record', String(record.recordId))
          : idOf('time', kit.sourceId, rowKey, String(occurrence)),
        kitItemId: kit.itemId,
        minutes: Math.round(minutes!),
        startedAt,
        endedAt,
      });
    });
  }
}

export function isSafeEntryPath(zip: JSZip, path: string) {
  const entry = zip.file(path);
  return (
    !!entry &&
    !entry.dir &&
    entry.unsafeOriginalName === path &&
    !path.startsWith('/') &&
    !path.includes('\\') &&
    !path.split('/').includes('..') &&
    PHOTO_EXTENSION.test(path)
  );
}

async function readPhotos(reader: Reader, result: GemsFlowExport, kitFor: KitLookup) {
  const file = 'photos.csv';
  const rows = await reader.csv(file, ['Project ID', 'Photo', 'File']);
  const covered = new Set<string>();
  const paths = new Set<string>();
  for (const { row, line } of rows ?? []) {
    const kit = kitFor(row['Project ID'], file, line);
    if (!kit) continue;
    const kind =
      row.Photo === 'Cover photo'
        ? 'cover'
        : row.Photo === 'Progress photo'
          ? 'progress'
          : undefined;
    if (!kind) {
      reader.warn('invalid_row', file, line, 'Photo');
      continue;
    }
    if (kind === 'cover' && covered.has(kit.itemId)) {
      reader.warn('extra_cover', file, line);
      continue;
    }
    const path = row.File?.trim() ?? '';
    if (!isSafeEntryPath(reader.zip, path)) {
      reader.warn('missing_photo', file, line, 'File');
      continue;
    }
    if (paths.has(path)) {
      reader.warn('duplicate_row', file, line, 'File');
      continue;
    }
    paths.add(path);
    if (kind === 'cover') covered.add(kit.itemId);
    result.photos.push({
      itemId: idOf(kind === 'cover' ? 'cover' : 'note', kit.itemId, path),
      kitItemId: kit.itemId,
      kind,
      path,
      title: clean(row['Image title']),
      date: reader.date(row['Date Added'], file, line, 'Date Added'),
    });
  }
}

const STOCK_COLUMNS = {
  round: 'Round',
  square: 'Square',
  special: 'Special',
  crystalRound: 'Crystal Round',
  crystalSquare: 'Crystal Square',
  crystalSpecial: 'Crystal Special',
} as const;

const pick = (row: Row, ...names: string[]) =>
  clean(names.map(name => row[name]).find(value => clean(value) !== undefined));

async function readColors(reader: Reader, result: GemsFlowExport, kitFor: KitLookup) {
  // Unverified: no sample export had project_colors.csv rows, so this follows the column names.
  let file = 'project_colors.csv';
  const keys = new Set<string>();
  for (const { row, line } of (await reader.csv(file, ['Project ID', 'Color Code'])) ?? []) {
    const kit = kitFor(row['Project ID'], file, line);
    const code = clean(row['Color Code']);
    if (!kit) continue;
    if (!code) {
      reader.warn('invalid_row', file, line, 'Color Code');
      continue;
    }
    const catalog = clean(row.Catalog);
    const drillType = clean(row['Drill Type']);
    const itemId = idOf(
      'kit-color',
      kit.sourceId,
      (catalog || 'DMC').toLowerCase(),
      code.toLowerCase(),
      drillType?.toLowerCase().replace(/[_ -]+/g, ' ') ?? ''
    );
    if (keys.has(itemId)) {
      reader.warn('duplicate_row', file, line);
      continue;
    }
    keys.add(itemId);
    result.kitColors.push({
      itemId,
      kitItemId: kit.itemId,
      code,
      name: clean(row['Color Name']),
      catalog,
      drillType,
      bagsRequired: reader.number(row['Bags Required'], file, line, 'Bags Required'),
      bagsShort: reader.number(row['Bags Short'], file, line, 'Bags Short'),
      problem: clean(row['Color Problem']),
      addedToSpares: parseYesNo(row['Added to Spares']),
    });
  }

  file = 'drill_stock.csv';
  for (const { row, line } of (await reader.csv(file, ['Color Code'])) ?? []) {
    const code = clean(row['Color Code']);
    if (!code) {
      reader.warn('invalid_row', file, line, 'Color Code');
      continue;
    }
    const catalog = clean(row.Catalog) ?? 'Unspecified';
    const amounts = Object.fromEntries(
      Object.entries(STOCK_COLUMNS).map(([key, column]) => [
        key,
        reader.number(row[column], file, line, column) ?? 0,
      ])
    ) as Record<keyof typeof STOCK_COLUMNS, number>;
    if (Object.values(amounts).every(amount => amount === 0)) continue;
    const itemId = idOf('stock', catalog, code);
    if (keys.has(itemId)) {
      reader.warn('duplicate_row', file, line);
      continue;
    }
    keys.add(itemId);
    result.drillStock.push({ itemId, code, name: clean(row['Color Name']), catalog, ...amounts });
  }

  file = 'custom_colors.csv';
  for (const { row, line } of (await reader.csv(file, [])) ?? []) {
    const code = pick(row, 'Code', 'Color Code');
    if (!code) {
      reader.warn('invalid_row', file, line, 'Code');
      continue;
    }
    const itemId = idOf('custom-color', code);
    if (keys.has(itemId)) {
      reader.warn('duplicate_row', file, line);
      continue;
    }
    keys.add(itemId);
    const { hex, isValid } = normalizeHex(pick(row, 'Hex', 'Hex Code', 'Color Hex'));
    if (!isValid) reader.warn('invalid_hex', file, line, 'Hex');
    result.customColors.push({ itemId, code, name: pick(row, 'Name', 'Color Name'), hex });
  }
}
