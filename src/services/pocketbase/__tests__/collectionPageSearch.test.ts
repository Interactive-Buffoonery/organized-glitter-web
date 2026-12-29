import { expect, it } from 'vitest';
import { collectionPageSearchFilter } from '../libraryCollections.service';

it('includes every numbered page when searching its shared label', () => {
  expect(collectionPageSearchFilter('Page')).toBe('');
});

it('searches revealed subjects for words contained in the page label', () => {
  expect(collectionPageSearchFilter('age')).toContain('revealed_subject');
});
