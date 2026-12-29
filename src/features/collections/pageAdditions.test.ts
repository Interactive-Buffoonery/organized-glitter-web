import { expect, it } from 'vitest';
import { pageAdditions } from './pageAdditions';

it('only adds missing page and collection pairs, even when another collection is complete', () => {
  const pages = [
    { id: 'a', title: 'Page 2' },
    { id: 'b', title: 'Page 87' },
  ];
  const memberships = [
    { parent: 'winter', page: 'a' },
    { parent: 'winter', page: 'b' },
    { parent: 'spring', page: 'a' },
  ];
  const changes = [
    { id: 'winter', name: 'Winter' },
    { id: 'spring', name: 'Spring' },
  ].flatMap(collection => pageAdditions(collection, pages, memberships));
  expect(changes).toStrictEqual([
    {
      parent: 'spring',
      item: { kind: 'page', id: 'b' },
      label: 'Spring, Page 87',
      present: true,
    },
  ]);
});
