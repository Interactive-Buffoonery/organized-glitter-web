import { describe, expect, it } from 'vitest';

import { escapeCsvField } from '@/utils/csv/csvExport';

describe('CSV export serializers', () => {
  it('escapes commas, quotes, and newlines consistently', () => {
    expect(escapeCsvField('Plain value')).toBe('Plain value');
    expect(escapeCsvField('Publisher, Inc.')).toBe('"Publisher, Inc."');
    expect(escapeCsvField('The "Best" Book')).toBe('"The ""Best"" Book"');
    expect(escapeCsvField('Line one\nLine two')).toBe('"Line one\nLine two"');
  });

  it('neutralizes spreadsheet formula injection with a leading apostrophe', () => {
    expect(escapeCsvField('=HYPERLINK("http://evil","x")')).toBe(
      '"\'=HYPERLINK(""http://evil"",""x"")"'
    );
    expect(escapeCsvField('+1234')).toBe("'+1234");
    expect(escapeCsvField('@SUM(A1:A9)')).toBe("'@SUM(A1:A9)");
    expect(escapeCsvField('\tleading tab')).toBe("'\tleading tab");
    expect(escapeCsvField('\rleading cr')).toBe('"\'\rleading cr"');
    expect(escapeCsvField('\nleading lf')).toBe('"\'\nleading lf"');
    expect(escapeCsvField('＝SUM(A1:A9)')).toBe("'＝SUM(A1:A9)");
    expect(escapeCsvField('＋SUM(A1:A9)')).toBe("'＋SUM(A1:A9)");
    expect(escapeCsvField('－SUM(A1:A9)')).toBe("'－SUM(A1:A9)");
    expect(escapeCsvField('＠SUM(A1:A9)')).toBe("'＠SUM(A1:A9)");
  });

  it('doubles leading apostrophes so text values round-trip through import', () => {
    expect(escapeCsvField("'=SUM(A1:A2)")).toBe("''=SUM(A1:A2)");
    expect(escapeCsvField("'Plain")).toBe("''Plain");
  });
});

it('keeps coloring page tags with their own page, including commas', async () => {
  const { buildColoringPageCsvRows, coloringPagesToCsv } = await import('../csvExport');
  const rows = buildColoringPageCsvRows({
    books: [{ id: 'b', title: 'Gardens' }],
    pagesByBookId: {
      b: [1, 2].map(pageNumber => ({ id: String(pageNumber), bookId: 'b', pageNumber })),
    },
    coloringMediums: [],
    coloringPageProgressNotes: [],
    pageTags: { '2': ['Blue, green', 'Spring'] },
  });
  const csv = coloringPagesToCsv(rows);
  expect(csv.split('\n')[0]).toMatch(/,Tags\r?$/);
  const { default: Papa } = await import('papaparse');
  expect(Papa.parse(csv, { header: true, skipEmptyLines: true }).data).toMatchObject([
    { 'Page Number': '1', Tags: '' },
    { 'Page Number': '2', Tags: 'Blue, green; Spring' },
  ]);
});
