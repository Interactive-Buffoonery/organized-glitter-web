import { expect, it } from 'vitest';
import { analyzeCSVFile } from '../csvColumnAnalysis';

it.each([
  ['Name,Title', false],
  ['Title,Name', true],
] as const)('reports the position of the selected title in %s', async (headers, first) => {
  const analysis = await analyzeCSVFile(new File([headers + '\nSky,Moon'], 'titles.csv'));
  expect(analysis.duplicateMappings[0].reason.includes('appears first')).toBe(first);
});
