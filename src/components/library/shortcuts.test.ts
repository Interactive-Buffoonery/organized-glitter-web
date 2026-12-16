import { expect, it } from 'vitest';
import { swipeShortcuts } from './shortcuts';

it('offers More only when swiping leaves actions in the menu', () => {
  expect(swipeShortcuts(['Edit'])).toStrictEqual(['Edit']);
  expect(swipeShortcuts(['Photo', 'Edit'])).toStrictEqual(['Photo', 'Edit']);
  expect(swipeShortcuts(['Pages', 'Status', 'Edit'])).toStrictEqual(['Pages', 'Status', 'More']);
});
