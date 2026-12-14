import { expect, it } from 'vitest';
import { spareBags } from '../chart';

it('looks up only the matching catalog and drill type without assuming missing stock is zero', () => {
  const stock = [{ catalog: 'DMC', code: '310', square: 5, crystal_square: 0.5 }];
  const color = { catalog: 'dmc', code: '310', drill_type: 'Crystal square' };
  expect(spareBags(color, stock)).toBe(0.5);
  expect(spareBags({ ...color, catalog: 'Custom' }, stock)).toBeUndefined();
  expect(spareBags({ ...color, drill_type: '' }, stock)).toBeUndefined();
});
