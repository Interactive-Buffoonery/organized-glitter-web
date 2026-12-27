import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';

import { matchGemsFlowKits, restoredProjectId } from '../match';
import { GEMSFLOW_MAX_ZIP_BYTES, readGemsFlowExport, type GemsFlowExport } from '../reader';

// All fixture data is invented.
const PROJECT_COLUMNS = [
  'Project ID',
  'Project Name',
  'Wishlist',
  'Status',
  'Tags',
  'Drill Type',
  'Full or Partial',
  'Width',
  'Height',
  'Unit',
  'Number of Colors',
  'Number of Drills',
  'Artist Name',
  'Obtained From',
  'Obtained From URL',
  'Price',
  'Shipping Cost',
  'Tax',
  'Currency',
  'Total Cost',
  'Sold Price',
  'Date Ordered',
  'Date Received',
  'Date Started',
  'Date Finished',
  'Date Abandoned',
  'Rating',
  'Hours Logged',
  'Notes',
  'Cover Photo',
];
const BASE_KIT: Record<string, string> = {
  'Project ID': 'p1',
  'Project Name': 'Moon Fox',
  Wishlist: 'No',
  Status: 'Started',
  'Drill Type': 'Square',
  Unit: 'cm',
};

const field = (value: string) => `"${value.replace(/"/g, '""')}"`;
const csv = (header: string[], rows: Record<string, string>[], newline = '\r\n') =>
  '\uFEFF' +
  [header.map(field), ...rows.map(row => header.map(name => field(row[name] ?? '')))]
    .map(cells => cells.join(','))
    .join(newline);

type Files = Record<string, string | Uint8Array>;
async function zipOf(files: Files) {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  return new Blob([await zip.generateAsync({ type: 'uint8array' })]);
}
const kits = (...rows: Record<string, string>[]) =>
  csv(
    PROJECT_COLUMNS,
    rows.map(row => ({ ...BASE_KIT, ...row }))
  );

async function read(files: Files, timeZone = 'UTC'): Promise<GemsFlowExport> {
  const result = await readGemsFlowExport(await zipOf({ 'projects.csv': kits({}), ...files }), {
    timeZone,
  });
  if (!result.ok) throw new Error(result.error);
  return result.export;
}

describe('readGemsFlowExport', () => {
  it('points to the spreadsheet row after multiline notes and blank lines', async () => {
    const projects = kits({ Notes: 'first\nsecond' }, { 'Project ID': 'p2', Unit: 'yards' });
    const result = await read({ 'projects.csv': projects.replace('\r\n"p2"', '\r\n\r\n"p2"') });
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'unknown_unit', row: 4 })
    );
  });

  it('keeps a comma in a tag name when the project lists its tag IDs', async () => {
    const result = await read({
      'projects.csv': kits({ Tags: 'Red, white' }),
      'gemsflow_collection.json': JSON.stringify({
        format: 'gemsflow-collection',
        projects: [{ id: 'p1', tags: ['t1'] }],
        tags: [{ id: 't1', label: 'Red, white' }],
      }),
    });
    expect(result.kits[0].tags).toEqual(['Red, white']);
  });

  it.each([
    ['inches', { Width: '10', Height: '12.5', Unit: 'in' }, { width: 25.4, height: 31.75 }],
    [
      'an unknown drill type',
      { 'Drill Type': 'Special', Notes: 'Gift for Ann' },
      { drillShape: undefined, notes: 'Gift for Ann\nDrill type: Special' },
    ],
    [
      'a sold price',
      { 'Sold Price': '45.5', Currency: 'EUR', Status: 'Completed - Gifted' },
      { status: 'completed', outcome: 'gifted', notes: 'Sold price: 45.5 EUR' },
    ],
    [
      'an abandoned kit',
      { 'Date Abandoned': '2024-03-01', Tags: 'Cats, Big' },
      { status: 'archived', tags: ['Cats', 'Big', 'abandoned'], notes: 'Abandoned: 2024-03-01' },
    ],
    [
      'literal null text and trailing spaces',
      {
        'Project Name': 'Moon Fox  ',
        'Artist Name': 'null',
        'Obtained From': 'null',
        'Obtained From URL': 'null',
        Notes: 'null',
      },
      { title: 'Moon Fox', artist: undefined, company: undefined, sourceUrl: undefined, notes: '' },
    ],
    [
      'blank and zero money',
      { Price: '0', 'Shipping Cost': '', Tax: '1.25', 'Total Cost': '' },
      { price: 0, shippingCost: undefined, tax: 1.25, totalCost: 1.25 },
    ],
    [
      'an exported total and rating',
      { Price: '20', 'Total Cost': '19.99', Rating: '4.6', Status: 'Completed - Kept' },
      { price: 20, totalCost: 19.99, rating: 5, outcome: 'kept' },
    ],
  ])('maps a kit with %s', async (_, row, expected) => {
    const { kits: read1 } = await read({ 'projects.csv': kits(row) });
    expect(read1[0]).toMatchObject(expected);
  });

  it.each([
    ['a calendar date', '2024-02-29', 'utf8', '\r\n', '2024-02-29', 0],
    ['an impossible date', '2025-02-29', 'utf8', '\r\n', undefined, 1],
    ['an invalid month', '2025-13-01', 'utf8', '\r\n', undefined, 1],
    ['an invalid day', '2025-02-32', 'utf8', '\r\n', undefined, 1],
    ['a month name', 'March 2, 2025', 'utf8', '\r\n', undefined, 1],
    ['an ISO time with an offset', '2024-07-27T23:00:00-04:00', 'utf8', '\r\n', undefined, 1],
    ['UTF-16 text', '2024-07-27', 'utf16le', '\r\n', '2024-07-27', 0],
    ['CR-only lines', '2024-07-27', 'utf8', '\r', '2024-07-27', 0],
  ] as const)('reads %s', async (_, date, encoding, newline, expected, warnings) => {
    const text = csv(PROJECT_COLUMNS, [{ ...BASE_KIT, 'Date Started': date }], newline);
    const bytes =
      encoding === 'utf16le'
        ? new Uint8Array(new Uint16Array([...text].map(c => c.charCodeAt(0))).buffer)
        : text;
    const result = await read({ 'projects.csv': bytes });
    expect(result.kits[0].dateStarted).toBe(expected);
    expect(result.warnings.filter(w => w.code === 'invalid_date')).toHaveLength(warnings);
  });

  it('prefers exact JSON instants, keeps CSV minutes, and fills logged hours once', async () => {
    const workLog = (rows: Record<string, string>[]) =>
      csv(['Project ID', 'Project Name', 'Started At', 'Ended At', 'Minutes'], rows);
    const started = Date.UTC(2024, 2, 10, 4, 30);
    const result = await read(
      {
        'projects.csv': kits(
          { 'Hours Logged': '2' },
          { 'Project ID': 'p2', 'Hours Logged': '0.5' }
        ),
        'work_log.csv': workLog([
          {
            'Project ID': 'p1',
            'Started At': '2024-03-09 23:30',
            'Ended At': '2024-03-10 00:15',
            Minutes: '45',
          },
          {
            'Project ID': 'p1',
            'Started At': '2024-03-11 10:00',
            'Ended At': '2024-03-11 10:00',
            Minutes: '0',
          },
          {
            'Project ID': 'p2',
            'Started At': '2024-03-09 23:30',
            'Ended At': '2024-03-10 00:15',
            Minutes: '45',
          },
          {
            'Project ID': 'gone',
            'Started At': '2024-03-09 23:30',
            'Ended At': '2024-03-10 00:15',
            Minutes: '5',
          },
        ]),
        'gemsflow_collection.json': JSON.stringify({
          format: 'gemsflow-collection',
          version: 1,
          projects: [
            {
              id: 'p1',
              workLogRecords: [
                { recordId: 'r1', timeStarted: started, timeEnded: started + 44 * 60_000 },
              ],
            },
          ],
          tags: [{ id: 't1', label: 'Cats', color: '#ff0000', description: '', position: 0 }],
        }),
      },
      'America/New_York'
    );
    const entries = result.timeEntries.map(({ kitItemId, startedAt, endedAt, minutes }) => [
      result.kits.find(kit => kit.itemId === kitItemId)?.sourceId,
      startedAt,
      endedAt,
      minutes,
    ]);
    expect(entries).toStrictEqual([
      ['p1', '2024-03-10T04:30:00.000Z', '2024-03-10T05:14:00.000Z', 45],
      ['p1', undefined, undefined, 75],
      ['p2', '2024-03-10T04:30:00.000Z', '2024-03-10T05:15:00.000Z', 45],
    ]);
    expect(result.warnings.map(w => w.code).sort()).toStrictEqual([
      'unknown_project',
      'zero_minutes',
    ]);
    expect(result.tags).toStrictEqual([
      expect.objectContaining({ label: 'Cats', color: '#ff0000', sourceId: 't1' }),
    ]);
  });

  it('reads spare drills, custom colors and kit colors', async () => {
    const result = await read({
      'drill_stock.csv': csv(
        [
          'Color Code',
          'Color Name',
          'Catalog',
          'Round',
          'Square',
          'Special',
          'Crystal Round',
          'Crystal Square',
          'Crystal Special',
        ],
        [
          { 'Color Code': '310', Catalog: 'DMC', Round: '0.5', Square: '2' },
          { 'Color Code': '310', Catalog: 'Custom', Square: '1' },
          { 'Color Code': '666', Catalog: 'DMC', Round: '0', Square: '0' },
        ]
      ),
      'custom_colors.csv': csv(
        ['Code', 'Name', 'Hex'],
        [
          { Code: 'C1', Name: 'Teal', Hex: '0a9' },
          { Code: 'C2', Name: 'Odd', Hex: 'zz' },
        ]
      ),
      'project_colors.csv': csv(
        [
          'Project ID',
          'Project Name',
          'Color Code',
          'Color Name',
          'Catalog',
          'Drill Type',
          'Bags Required',
          'Color Problem',
          'Bags Short',
          'Added to Spares',
        ],
        [
          {
            'Project ID': 'p1',
            'Color Code': '310',
            Catalog: 'DMC',
            'Bags Required': '1.5',
            'Bags Short': '0.5',
            'Color Problem': 'Wrong shade',
            'Added to Spares': 'true',
          },
        ]
      ),
    });
    expect(result.drillStock.map(s => [s.catalog, s.code, s.round, s.square])).toStrictEqual([
      ['DMC', '310', 0.5, 2],
      ['Custom', '310', 0, 1],
    ]);
    expect(new Set(result.drillStock.map(s => s.itemId)).size).toBe(2);
    expect(result.customColors.map(c => [c.code, c.hex])).toStrictEqual([
      ['C1', '#00AA99'],
      ['C2', undefined],
    ]);
    expect(result.kitColors[0]).toMatchObject({
      bagsRequired: 1.5,
      bagsShort: 0.5,
      problem: 'Wrong shade',
      addedToSpares: true,
    });
    expect(result.warnings.map(w => w.code)).toStrictEqual(['invalid_hex']);
  });

  it('keeps the first cover and warns about extra covers and missing files', async () => {
    const result = await read({
      'photos.csv': csv(
        ['Project ID', 'Project Name', 'Photo', 'Image title', 'Date Added', 'Link', 'File'],
        [
          { 'Project ID': 'p1', Photo: 'Cover photo', File: 'photos/Moon 🦊/cover.jpg' },
          { 'Project ID': 'p1', Photo: 'Cover photo', File: 'photos/Moon 🦊/cover.png' },
          {
            'Project ID': 'p1',
            Photo: 'Progress photo',
            'Date Added': '2024-07-27',
            'Image title': 'Day one',
            File: 'photos/Moon 🦊/progress-01.webp',
          },
          {
            'Project ID': 'p1',
            Photo: 'Progress photo',
            'Date Added': '2024-07-28',
            File: 'photos/Moon 🦊/progress-02.jpg',
          },
          {
            'Project ID': 'p1',
            Photo: 'Progress photo',
            'Date Added': '2024-07-28',
            File: '../escape.jpg',
          },
        ]
      ),
      'photos/Moon 🦊/cover.jpg': new Uint8Array([1]),
      'photos/Moon 🦊/cover.png': new Uint8Array([2]),
      'photos/Moon 🦊/progress-01.webp': new Uint8Array([3]),
    });
    expect(result.photos.map(p => [p.kind, p.path, p.date, p.title])).toStrictEqual([
      ['cover', 'photos/Moon 🦊/cover.jpg', undefined, undefined],
      ['progress', 'photos/Moon 🦊/progress-01.webp', '2024-07-27', 'Day one'],
    ]);
    expect(result.warnings.map(w => w.code)).toStrictEqual([
      'extra_cover',
      'missing_photo',
      'missing_photo',
    ]);
  });

  it.each([
    ['not a ZIP', async () => new Blob(['hello']), 'wrong_type'],
    [
      'too large',
      async () =>
        Object.defineProperty(new Blob([]), 'size', { value: GEMSFLOW_MAX_ZIP_BYTES + 1 }),
      'too_large',
    ],
    [
      'a ZIP bomb',
      async () => {
        const zip = new JSZip().file('projects.csv', '0'.repeat(8 * 1024 * 1024));
        return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      },
      'too_large',
    ],
    ['another ZIP', async () => zipOf({ 'notes.txt': 'hi' }), 'not_gemsflow'],
    ['no kits', async () => zipOf({ 'projects.csv': csv(PROJECT_COLUMNS, []) }), 'empty_export'],
  ])('rejects %s', async (_, file, error) => {
    expect(await readGemsFlowExport(await file())).toStrictEqual({ ok: false, error });
  });
});

describe('matchGemsFlowKits', () => {
  it('gives the same ids on a second read, so every kit counts as already imported', async () => {
    const files = {
      'projects.csv': kits({}, { 'Project ID': 'p2', 'Project Name': 'Sun Owl' }),
      'work_log.csv': csv(
        ['Project ID', 'Project Name', 'Started At', 'Ended At', 'Minutes'],
        [
          {
            'Project ID': 'p2',
            'Started At': '2024-03-09 10:00',
            'Ended At': '2024-03-09 11:00',
            Minutes: '60',
          },
        ]
      ),
    };
    const ids = (result: GemsFlowExport) => [
      ...result.kits.map(k => k.itemId),
      ...result.timeEntries.map(t => t.itemId),
    ];
    const first = await read(files);
    const second = await read(files);
    expect(ids(second)).toStrictEqual(ids(first));
    const library = first.kits.map(kit => ({
      id: restoredProjectId('acct', kit.itemId),
      title: 'Renamed later',
    }));
    expect(matchGemsFlowKits(second.kits, 'acct', library).map(m => m.kind)).toStrictEqual([
      'imported',
      'imported',
    ]);
  });

  it.each([
    ['NFKC width forms', 'Ｍｏｏｎ Ｆｏｘ', 30, 'match'],
    ['outer spaces', '  Moon Fox ', 30, 'match'],
    ['inner whitespace', 'Moon \t Fox', 30, 'match'],
    ['letter case', 'MOON fox', 30, 'match'],
    ['accents', 'Moón Fox', 30, 'new'],
    ['a different size', 'Moon Fox', 99, 'new'],
  ])('matches a library kit that differs by %s: %s', async (_, title, width, kind) => {
    const { kits: read1 } = await read({
      'projects.csv': kits({ 'Obtained From': 'Art Shop', Width: '30' }),
    });
    const library = [{ id: 'lib1', title, company: ' art  SHOP', width }];
    expect(matchGemsFlowKits(read1, 'acct', library)).toStrictEqual([
      kind === 'match'
        ? { kit: read1[0], kind, libraryId: 'lib1' }
        : { kit: read1[0], kind, libraryId: undefined },
    ]);
  });
});

it('keeps a collection with spare drills and no kits without guessing the catalog', async () => {
  const result = await read({
    'projects.csv': csv(PROJECT_COLUMNS, []),
    'drill_stock.csv': csv(['Color Code', 'Round'], [{ 'Color Code': '310', Round: '1' }]),
  });
  expect(result.kits).toEqual([]);
  expect(result.drillStock[0].catalog).toBe('Unspecified');
});

it('keeps one chart row per drill type when a kit repeats a color', async () => {
  const result = await read({
    'project_colors.csv': csv(
      ['Project ID', 'Color Code', 'Catalog', 'Drill Type'],
      ['Square', 'Round', ' square '].map(shape => ({
        'Project ID': 'p1',
        'Color Code': '310',
        Catalog: 'DMC',
        'Drill Type': shape,
      }))
    ),
  });
  expect(result.kitColors.map(row => row.drillType)).toEqual(['Square', 'Round']);
  expect(new Set(result.kitColors.map(row => row.itemId)).size).toBe(2);
});
