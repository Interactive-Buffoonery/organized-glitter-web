import { it, expect } from 'vitest';
import { coloringBooksToCsv, coloringPagesToCsv } from '@/utils/csv/csvExport';
import { readCsvText } from '@/utils/csv/csvImport';
import { planColoringCsv } from './coloringCsv';

const book = { id: 'one', title: 'Café Garden', publisherName: 'Wild Ink', totalPages: 4 };
it.each([
  ['Feb 29 2024', '2024-02-29'],
  ['2024-02-29T23:00:00-07:00', '2024-02-29'],
  ['2025-02-29', null],
])('reads the written day in a UTF-16 spreadsheet with CR rows (%s)', async (raw, expected) => {
  const bytes = Buffer.from('\ufeffTitle,Total Pages,Date Purchased\rGarden,4,' + raw, 'utf16le');
  const text = await readCsvText({
    arrayBuffer: async () => Uint8Array.from(bytes).buffer,
  } as File);
  if (!expected) expect(() => planColoringCsv(text, [])).toThrow(/date/i);
  else
    expect(planColoringCsv(text, [])).toMatchObject([
      { book: { date_purchased: expected, total_pages: 4 } },
    ]);
});
it('recognizes exported books and skips ambiguous page matches', () => {
  const csv = coloringBooksToCsv([book]);
  expect(planColoringCsv(csv, [book])).toMatchObject([{ skip: expect.any(String) }]);
  const pages = coloringPagesToCsv([
    {
      bookTitle: ' CAFÉ   garden ',
      publisherName: 'wild ink',
      pageNumber: 2,
      tags: ['blue, green', 'May'],
      mediumNames: [],
      progressNoteCount: 0,
      photoCount: 0,
    },
  ]);
  expect(planColoringCsv(pages, [book])).toMatchObject([
    { bookId: 'one', number: 2, tags: ['blue, green', 'May'] },
  ]);
  expect(planColoringCsv(pages, [book, { ...book, id: 'two' }])).toMatchObject([
    { skip: expect.any(String) },
  ]);
});

it('rejects zero pages before any book can be imported', () => {
  expect(() => planColoringCsv('Title,Total Pages\nBirds,4\nFlowers,0', [])).toThrow(/Row 3/);
});

it('skips a repeated title when the later row omits its publisher', () => {
  const rows = planColoringCsv('Title,Publisher,Total Pages\nGarden,Ink,4\nGarden,,4', []);
  expect(rows[1].skip).toBe('Repeated row');
});
