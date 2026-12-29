import { expect, it } from 'vitest';
import { generateSlug } from './slugify';

it('provides a required tag slug when no ASCII characters survive', () => {
  expect(generateSlug('花')).toBe('tag');
});
