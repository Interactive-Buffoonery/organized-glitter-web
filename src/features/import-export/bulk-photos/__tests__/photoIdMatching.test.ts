import { expect, it } from 'vitest';
import { analyzePhotoFiles } from '../analyzePhotoFiles';

it.each([
  ['FIRST/notes_second.jpg', 'first', 'project-progress-note'],
  ['FIRST/wip写真.jpg', 'first', 'project-progress-note'],
  ['second/FIRST.jpg', 'first', 'project-cover'],
  ['other/SECOND.jpg', 'second', 'project-cover'],
  ['legacy/old.ID-1.jpg', 'old.id-1', 'project-cover'],
  ['prefixfirst/second2.jpg', undefined, undefined],
] as const)('matches complete photo IDs in library order for %s', (path, id, type) => {
  const [row] = analyzePhotoFiles(
    [{ file: new File([], 'photo.jpg', { type: 'image/jpeg' }), path }],
    {
      diamondProjects: ['first', 'second', 'old.id-1'].map(id => ({
        id,
        title: 'Mountain Lake',
        status: 'purchased',
        userId: 'owner',
        createdAt: '',
        updatedAt: '',
      })),
      coloringBooks: [],
      coloringPages: [],
    }
  );
  expect([row.targetId, row.targetType]).toStrictEqual([id, type]);
});
