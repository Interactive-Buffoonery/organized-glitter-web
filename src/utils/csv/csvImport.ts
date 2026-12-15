import { ProjectType } from '@/types/project';
import Papa from 'papaparse';
import { EXPECTED_COLUMNS } from '@/utils/csv/csvColumns';
import { logger } from '@/utils/logger';
import { normalizeStatus, validateKitCategoryValue } from '@/utils/csv/csvValidation';
import { restoreCsvFormulaTextField } from '@/utils/csv/csvFormulaSafety';

export type ParsedCsvProject = Partial<ProjectType> & { csvRow: number };

const countLineBreaks = (text: string) => text.match(/\r\n|\r|\n/g)?.length ?? 0;

const withoutTrailingNewline = (text: string, end: number) => {
  if (text[end - 1] === '\n') end--;
  if (text[end - 1] === '\r') end--;
  return end;
};

export interface ParsedCsvData {
  projects: ParsedCsvProject[];
  allUniqueTagNames: string[];
}

/**
 * Parse a single CSV row into a project object
 * @param row The CSV row data
 * @returns Partial project object or null if invalid
 */
const parseProjectFromRow = (row: Record<string, string>): Partial<ProjectType> | null => {
  const project: Partial<ProjectType> = {};

  // Map values to project object using flexible header matching
  const title = getTextFieldValue(row, EXPECTED_COLUMNS.title.aliases);
  if (!title) {
    // Skip projects without a title (required field)
    return null;
  }
  project.title = title;

  const status = getTextFieldValue(row, EXPECTED_COLUMNS.status.aliases);
  if (status) {
    project.status = normalizeStatus(status).normalized;
  }

  const company = getTextFieldValue(row, EXPECTED_COLUMNS.company.aliases);
  if (company) {
    project.company = company;
  }

  const artist = getTextFieldValue(row, EXPECTED_COLUMNS.artist.aliases);
  if (artist) {
    project.artist = artist;
  }

  // Handle dimensions - support both separate width/height and combined dimensions
  // Also support legacy "Length" header for backward compatibility
  const width = getFieldValue(row, EXPECTED_COLUMNS.width.aliases);
  if (width) {
    const widthValue = parseLength(width);
    if (widthValue !== undefined) {
      project.width = widthValue;
    }
  }

  const height = getFieldValue(row, EXPECTED_COLUMNS.height.aliases); // Support legacy "Length" header
  if (height) {
    const heightValue = parseLength(height);
    if (heightValue !== undefined) {
      project.height = heightValue;
    }
  }

  // Backwards compatibility: if dimensions column exists but width/height don't
  const dimensions = getFieldValue(row, EXPECTED_COLUMNS.dimensions.aliases);
  if (dimensions && !project.width && !project.height) {
    // Match the complete pair so malformed values cannot supply partial dimensions.
    const match = dimensions.trim().match(DIMENSIONS_PATTERN);
    if (match) {
      const [, widthText, widthUnit, heightText, heightUnit] = match;
      project.width = toCentimeters(parseFloat(widthText), widthUnit ?? heightUnit);
      project.height = toCentimeters(parseFloat(heightText), heightUnit ?? widthUnit);
    }
  }

  const drillShape = getTextFieldValue(row, EXPECTED_COLUMNS.drillShape.aliases);
  if (drillShape) {
    project.drillShape = drillShape;
  }

  const canvasType = getTextFieldValue(row, EXPECTED_COLUMNS.canvasType.aliases);
  if (canvasType) {
    project.canvasType = canvasType;
  }

  const drillType = getTextFieldValue(row, EXPECTED_COLUMNS.drillType.aliases);
  if (drillType) {
    project.drillType = drillType;
  }

  const kitCategory = getTextFieldValue(row, EXPECTED_COLUMNS.kitCategory.aliases);
  if (kitCategory) {
    const validatedCategory = validateKitCategoryValue(kitCategory);
    if (validatedCategory) {
      project.kitCategory = validatedCategory;
    }
  }

  const datePurchased = getFieldValue(row, EXPECTED_COLUMNS.datePurchased.aliases);
  if (datePurchased) {
    project.datePurchased = getCsvCalendarDay(datePurchased);
  }

  const dateStarted = getFieldValue(row, EXPECTED_COLUMNS.dateStarted.aliases);
  if (dateStarted) {
    project.dateStarted = getCsvCalendarDay(dateStarted);
  }

  const dateCompleted = getFieldValue(row, EXPECTED_COLUMNS.dateCompleted.aliases);
  if (dateCompleted) {
    project.dateCompleted = getCsvCalendarDay(dateCompleted);
  }

  const notes = getTextFieldValue(row, EXPECTED_COLUMNS.generalNotes.aliases);
  if (notes) {
    project.generalNotes = notes;
  }

  const sourceUrl = getTextFieldValue(row, EXPECTED_COLUMNS.sourceUrl.aliases);
  if (sourceUrl) {
    project.sourceUrl = sourceUrl;
  }

  const totalDiamonds = getFieldValue(row, EXPECTED_COLUMNS.totalDiamonds.aliases);
  if (totalDiamonds) {
    // Remove commas and other formatting characters, then parse as integer.
    // Only accept strictly positive integers; the create-time zod schema
    // rejects 0 with `.positive()`, so coerce 0/negative to "unset" here
    // rather than letting the row fail on submit.
    const cleanedValue = totalDiamonds.replace(/[,\s]/g, '');
    const diamondCount = parseInt(cleanedValue, 10);
    if (!isNaN(diamondCount) && diamondCount > 0) {
      project.totalDiamonds = diamondCount;
    }
  }

  const colorCount = getFieldValue(row, EXPECTED_COLUMNS.colorCount.aliases);
  if (colorCount) {
    const cleanedValue = colorCount.replace(/[,\s]/g, '');
    if (/^\d+$/.test(cleanedValue)) {
      const parsedColorCount = parseInt(cleanedValue, 10);
      if (parsedColorCount > 0) {
        project.colorCount = parsedColorCount;
      }
    }
  }

  const dateReceived = getFieldValue(row, EXPECTED_COLUMNS.dateReceived.aliases);
  if (dateReceived) {
    project.dateReceived = getCsvCalendarDay(dateReceived);
  }

  // Handle tags - parse semicolon-separated tag names
  const tagsString = getTextFieldValue(row, EXPECTED_COLUMNS.tags.aliases);
  if (tagsString) {
    // Split by semicolon and clean up tag names
    const tagNames = tagsString
      .split(';')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0);

    project.tagNames = tagNames;
  } else {
    // Ensure consistent behavior: always include tagNames as empty array when no tags
    project.tagNames = [];
  }

  return project;
};

/**
 * Parse CSV data into an array of project objects using Papa Parse
 * @param csvContent The CSV content as a string
 * @param onProgress Optional progress callback for large files
 * @returns Promise that resolves to an object containing projects and all unique tag names
 */
export const parseCsvToProjects = (
  csvContent: string,
  onProgress?: (progress: number) => void
): Promise<ParsedCsvData> => {
  return new Promise((resolve, reject) => {
    if (!csvContent.trim()) {
      reject(new Error('CSV content is empty'));
      return;
    }

    const content = csvContent.replace(/^\uFEFF/, '');
    const projects: ParsedCsvProject[] = [];
    const parsingWarnings: Papa.ParseError[] = [];
    let scannedTo = 0;
    let newlinesBeforeScan = 0;

    Papa.parse(content, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header: string) => header.toLowerCase().trim(),
      step: results => {
        parsingWarnings.push(...results.errors);
        const row = results.data as Record<string, string>;
        const recordEnd = withoutTrailingNewline(content, results.meta.cursor);
        newlinesBeforeScan += countLineBreaks(content.slice(scannedTo, recordEnd));
        scannedTo = recordEnd;
        const csvRow = newlinesBeforeScan + 1 - countLineBreaks(Object.values(row).join('\0'));

        try {
          const project = parseProjectFromRow(row);
          if (project) projects.push({ ...project, csvRow });
        } catch (error) {
          logger.warn('Error processing CSV row:', error, row);
        }
        if (onProgress) {
          const progress = Math.round((results.meta.cursor / content.length) * 100);
          onProgress(Math.min(progress, 99));
        }
      },
      complete: () => {
        try {
          if (parsingWarnings.length > 0) {
            logger.warn('CSV parsing warnings:', parsingWarnings);
          }
          onProgress?.(100);

          const allTagNamesArrays = projects.map(p => p.tagNames || []);
          const allUniqueTagNames = Array.from(new Set(allTagNamesArrays.flat()));

          resolve({ projects, allUniqueTagNames });
        } catch (error) {
          reject(error);
        }
      },
      error: (error: unknown) => {
        const errorMessage = error instanceof Error ? error.message : String(error);
        reject(new Error(`CSV parsing failed: ${errorMessage}`));
      },
    });
  });
};

/** Decode like FileReader.readAsText: a UTF-16 byte order mark picks the encoding, otherwise UTF-8. */
export const readCsvText = async (file: File) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
};

/**
 * Parse a CSV file. Import files are size-capped, so the text is read whole and
 * shares one parser that knows each record's line.
 */
export const parseCsvFileToProjects = async (
  file: File,
  onProgress?: (progress: number) => void
): Promise<ParsedCsvData> => {
  const csvContent = await readCsvText(file);
  if (!csvContent.trim()) {
    onProgress?.(100);
    return { projects: [], allUniqueTagNames: [] };
  }
  return parseCsvToProjects(csvContent, onProgress);
};

/**
 * Get field value using flexible header matching
 */
const getFieldValue = (
  row: Record<string, string>,
  possibleHeaders: readonly string[]
): string | undefined => {
  for (const header of possibleHeaders) {
    const value = row[header];
    if (value && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
};

const getTextFieldValue = (
  row: Record<string, string>,
  possibleHeaders: readonly string[]
): string | undefined => {
  const value = getFieldValue(row, possibleHeaders);
  return value ? restoreCsvFormulaTextField(value) : undefined;
};

const DATE_PARTS = [
  /^(?<year>\d{4})(?<sep>[-/])(?<month>\d{1,2})\k<sep>(?<day>\d{1,2})/,
  /^(?<month>\d{1,2})\/(?<day>\d{1,2})\/(?<year>\d{4}|\d{2})/,
  /^(?<monthName>[a-z]{3,9})\.?\s+(?<day>\d{1,2}),?\s+(?<year>\d{4})/i,
  /^(?<day>\d{1,2})[-\s](?<monthName>[a-z]{3,9})\.?[-\s](?<year>\d{4}|\d{2})/i,
];
const TIME_SUFFIX =
  /^(?:T(?=\d{2})|,?\s+)(\d{1,2}):([0-5]\d)(?::([0-5]\d)(?:\.(\d+))?)?(?:\s*([ap]m))?(?:\s*(?:Z|GMT|UTC))?(?:\s*[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/i;
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const monthNumber = (name: string) => {
  const index = MONTHS.findIndex(month => month.startsWith(name.toLowerCase()));
  return index < 0 ? undefined : String(index + 1);
};

const fullYear = (year: string) =>
  year.length === 4 ? year : String(Number(year) + (Number(year) < 50 ? 2000 : 1900));

const isReadableTime = (suffix: string) => {
  if (!suffix) return true;
  const time = suffix.match(TIME_SUFFIX);
  if (!time) return false;
  const [, hour, minutes, seconds = '00', fraction = '', meridiem] = time;
  if (meridiem) return Number(hour) >= 1 && Number(hour) <= 12;
  const endOfDay = `${hour}:${minutes}:${seconds}` === '24:00:00' && !/[1-9]/.test(fraction);
  return Number(hour) < 24 || endOfDay;
};

/**
 * Read the calendar day from the date part alone, so no time or timezone can
 * move it and validation can reject impossible dates. Text that cannot be
 * read safely is returned as is, so validation reports it.
 */
export const getCsvCalendarDay = (dateStr: string): string | undefined => {
  if (!dateStr) return undefined;

  for (const pattern of DATE_PARTS) {
    const match = dateStr.match(pattern);
    if (!match?.groups) continue;
    const { year, day, monthName } = match.groups;
    const month = monthName ? monthNumber(monthName) : match.groups.month;
    if (!month || !isReadableTime(dateStr.slice(match[0].length))) return dateStr;
    return `${fullYear(year)}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  return dateStr;
};

const LENGTH_UNIT = String.raw`(inches|inch|in\.?|"|”|″|cm)`;
const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const LENGTH_PATTERN = new RegExp(`^${NUMBER}\\s*${LENGTH_UNIT}?$`, 'i');
const DIMENSIONS_PATTERN = new RegExp(
  `^${NUMBER}\\s*${LENGTH_UNIT}?\\s*[x×]\\s*${NUMBER}\\s*${LENGTH_UNIT}?$`,
  'i'
);

/** The app stores sizes in centimeters, so an explicit inch unit is converted. */
const toCentimeters = (value: number, unit?: string) =>
  unit && unit.toLowerCase() !== 'cm' ? Math.round(value * 2.54 * 100) / 100 : value;

const parseLength = (text: string): number | undefined => {
  const match = text.trim().match(LENGTH_PATTERN);
  if (match) return toCentimeters(parseFloat(match[1]), match[2]);
  const value = parseFloat(text);
  return isNaN(value) ? undefined : value;
};

export interface LibraryMatchFields {
  title?: string;
  company?: string;
  width?: number;
  height?: number;
  drillShape?: string;
  sourceUrl?: string;
  datePurchased?: string;
}

const normalizeMatchText = (value?: string) =>
  (value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

/** Lowercases the host, drops a default port and one trailing path slash. */
const canonicalUrl = (value?: string) => {
  const trimmed = (value ?? '').trim();
  try {
    const url = new URL(trimmed);
    return `${url.protocol}//${url.host}${url.pathname.replace(/(.)\/$/, '$1')}${url.search}${url.hash}`;
  } catch {
    return trimmed;
  }
};

/** Details that tell two copies of the same kit apart. Blank means unknown. */
const kitDetails = (kit: LibraryMatchFields) => [
  kit.width || '',
  kit.height || '',
  normalizeMatchText(kit.drillShape),
  canonicalUrl(kit.sourceUrl),
  (kit.datePurchased ?? '').slice(0, 10),
];

const sameDetail = (a: string | number, b: string | number) =>
  typeof a === 'number' && typeof b === 'number'
    ? Math.round(Math.abs(a - b) * 100) <= 10
    : a === b;

const agreement = (row: (string | number)[], kit: (string | number)[]) => {
  let shared = 0;
  for (let i = 0; i < row.length; i++) {
    if (!row[i] || !kit[i]) continue;
    if (!sameDetail(row[i], kit[i])) return -1;
    shared++;
  }
  return shared;
};

/**
 * Matches each row to a kit in the library by title and company,
 * unless a detail known on both sides (size, drill shape, product URL,
 * purchase date) conflicts. Each library kit absorbs at most one row, and a
 * shortened row tries its original title first.
 */
// ponytail: greedy (most detailed rows pick first, best-fitting kit wins); optimal bipartite matching if users report it
export const matchLibraryKits = <T extends LibraryMatchFields>(
  rows: readonly (LibraryMatchFields & { originalTitle?: string })[],
  library: readonly T[]
): (T | undefined)[] => {
  type Candidate = { kit: T; details: ReturnType<typeof kitDetails> };
  const kitsByTitle = new Map<string, Map<string, Candidate[]>>();
  for (const kit of library) {
    const title = normalizeMatchText(kit.title);
    const company = normalizeMatchText(kit.company);
    const kitsByCompany = kitsByTitle.get(title) ?? new Map<string, Candidate[]>();
    kitsByCompany.set(company, [
      ...(kitsByCompany.get(company) ?? []),
      { kit, details: kitDetails(kit) },
    ]);
    kitsByTitle.set(title, kitsByCompany);
  }

  const rowDetails = rows.map(kitDetails);
  const known = (details: (string | number)[]) => details.filter(Boolean).length;
  const order = rows
    .map((_, index) => index)
    .sort((a, b) => known(rowDetails[b]) - known(rowDetails[a]));

  const matches = rows.map<T | undefined>(() => undefined);
  for (const index of order) {
    const row = rows[index];
    const titles = new Set([row.originalTitle, row.title].filter(Boolean).map(normalizeMatchText));
    for (const title of titles) {
      const kits = kitsByTitle.get(title)?.get(normalizeMatchText(row.company)) ?? [];
      let best = -1;
      let bestAgreement = -1;
      kits.forEach((kit, kitIndex) => {
        const shared = agreement(rowDetails[index], kit.details);
        if (shared > bestAgreement) [best, bestAgreement] = [kitIndex, shared];
      });
      if (best >= 0) {
        matches[index] = kits.splice(best, 1)[0].kit;
        break;
      }
    }
  }
  return matches;
};

export const findLibraryMatches = (
  rows: readonly (LibraryMatchFields & { originalTitle?: string })[],
  library: readonly LibraryMatchFields[]
): boolean[] => matchLibraryKits(rows, library).map(Boolean);
