import { expect, it } from 'vitest';
import { findDevice, parseArgs } from '../../e2e/screen-review/ios-simulator-review.mjs';

it('falls back only when the simulator was not explicitly requested', () => {
  const available = { name: 'iPhone 16', deviceTypeIdentifier: 'iPhone', udid: 'available' };
  expect(findDevice([available], parseArgs([]).device)).toBe(available);
  expect(findDevice([available], parseArgs(['--device', 'iPhone 17']).device)).toBeNull();
});
