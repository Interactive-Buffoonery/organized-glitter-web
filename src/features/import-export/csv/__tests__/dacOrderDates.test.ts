import { describe, expect, it } from 'vitest';

import {
  markDacDuplicateProjects,
  parseDacCsvContent,
  parseDacCsvFile,
} from '@/features/import-export/csv/dacImport';

describe('Diamond Art Club order dates', () => {
  it.each([
    ['2/30/2026', undefined, [2]],
    ['2024/02/31', undefined, [2]],
    ['Feb 29, 2025', undefined, [2]],
    ['2025-02-29T23:30:00-05:00', undefined, [2]],
    ['February 29, 2024', '2024-02-29', []],
    ['2024-02-29T23:30:00-05:00', '2024-03-01', []],
  ] as const)('checks the written day of %s before applying any offset', (date, expected, rows) => {
    const { projects, warnings } = parseDacCsvContent(`Date,Products\r"${date}",Meadow\r`);

    expect(projects.map(project => project.datePurchased)).toStrictEqual([expected]);
    expect(warnings.map(warning => warning.row)).toStrictEqual(rows);
  });

  it('keeps a bad date distinct from a real March order when reimporting a UTF-16 export', async () => {
    const csv = '\uFEFFDate,Products\r2/30/2026,Café Moon\r3/2/2026,Café Moon\r';
    const file = new File(
      [new Uint16Array(Array.from(csv, char => char.charCodeAt(0)))],
      'dac.csv'
    );
    const { projects } = await parseDacCsvFile(file);

    const matches = markDacDuplicateProjects(projects, [
      { title: ' CAFÉ MOON ', company: ' diamond art club ', datePurchased: '2026-03-02' },
    ]);

    expect(matches.map(project => project.duplicateReason)).toStrictEqual([
      undefined,
      'existing-library',
    ]);
  });
});
