import { expect, it } from 'vitest';
import { sectionProgress } from './sections';

it('uses saved minutes per checked section and reserves 100% for the last mark', () => {
  expect(sectionProgress(24, 9, 360)).toStrictEqual({ percent: 38, left: 600 });
  expect(sectionProgress(1040, 1039, 12)).toStrictEqual({ percent: 99, left: 0 });
  expect(sectionProgress(1040, 1040, 12).percent).toBe(100);
  expect(sectionProgress(24, 0, 360).left).toBeNull();
  expect(sectionProgress(24, 9, 0).left).toBeNull();
});
