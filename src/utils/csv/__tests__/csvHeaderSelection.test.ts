import { expect, it } from 'vitest';
import { analyzeCSVFile } from '../csvColumnAnalysis';

it('selects the preferred title and keeps single and unknown columns distinct', async () => {
  const analysis = await analyzeCSVFile(
    new File(['Name,Status,Title,Extra\nFox,stash,Moon,x'], 'headers.csv')
  );
  expect(analysis.detectedColumns).toStrictEqual([
    { csvHeader: 'Title', mappedTo: 'title', confidence: 'exact' },
    { csvHeader: 'Status', mappedTo: 'status', confidence: 'exact' },
  ]);
  expect(analysis.unmappedColumns).toStrictEqual(['Name', 'Extra']);
  expect(analysis.duplicateMappings.map(mapping => mapping.selectedHeader)).toStrictEqual([
    'Title',
  ]);
  expect(analysis.missingRequired).toStrictEqual([]);
});
