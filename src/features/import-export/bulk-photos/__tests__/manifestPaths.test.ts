import { expect, it } from 'vitest';
import { analyzePhotoFiles } from '../analyzePhotoFiles';

const library = {
  diamondProjects: ['first', 'second'].map(id => ({
    id,
    title: id,
    status: 'purchased' as const,
    userId: 'owner',
    createdAt: '',
    updatedAt: '',
  })),
  coloringBooks: [],
  coloringPages: [],
};

it('prefers the normalized full path over a bare filename and rejects duplicate paths', () => {
  const files = [
    { file: new File([], 'cover.jpg', { type: 'image/jpeg' }), path: 'Café/cover.jpg' },
  ];
  const entries = [
    { path: 'cover.jpg', targetRef: 'project:first' },
    { path: '  CAFÉ\\//COVER.JPG ', targetRef: 'project:second' },
  ];
  const [row] = analyzePhotoFiles(files, library, entries);
  expect(row.targetId).toBe('second');
  expect(() => analyzePhotoFiles(files, library, [...entries, { path: 'Café/cover.jpg' }])).toThrow(
    'file entry 3 duplicates the path in entry 2'
  );
});
