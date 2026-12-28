import { expect, it, vi, afterEach } from 'vitest';
import { renderWithProviders, screen } from '@/test-utils';
import { useBulkPhotoImport } from '@/hooks/useBulkPhotoImport';
import { analyzePhotoFiles } from '../bulk-photos/analyzePhotoFiles';
import type { BulkPhotoLibrary } from '../bulk-photos/types';
import { PhotoImportTask } from './PhotoImportTask';

afterEach(() => vi.restoreAllMocks());

it('blocks inclusion until cover overwrites are allowed', () => {
  // jsdom cannot create preview URLs for uploaded files.
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cover');
  const library: BulkPhotoLibrary = {
    diamondProjects: [
      {
        id: 'fox',
        title: 'Fox',
        userId: 'owner',
        status: 'purchased',
        imageUrl: 'saved.jpg',
        createdAt: '',
        updatedAt: '',
      },
    ],
    coloringBooks: [],
    coloringPages: [],
  };
  const rows = analyzePhotoFiles([{ file: new File(['photo'], 'fox.jpg') }], library);
  function Review() {
    return (
      <PhotoImportTask
        bulkPhotoImport={{ ...useBulkPhotoImport(), rows, library }}
        disabled={false}
        showProgress={false}
      />
    );
  }
  renderWithProviders(<Review />);
  expect(screen.getByRole('checkbox', { name: 'Include fox.jpg' })).toBeDisabled();
});

it('waits for the photo URL before showing the thumbnail', () => {
  // jsdom cannot create preview URLs for uploaded files.
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    expect(screen.queryByAltText('')).toBeNull();
    return 'blob:fox';
  });
  const library = { diamondProjects: [], coloringBooks: [], coloringPages: [] };
  const rows = analyzePhotoFiles([{ file: new File(['photo'], 'fox.jpg') }], library);
  function Review() {
    return (
      <PhotoImportTask
        bulkPhotoImport={{ ...useBulkPhotoImport(), rows, library }}
        disabled={false}
        showProgress={false}
      />
    );
  }
  renderWithProviders(<Review />);
  expect(screen.getByAltText('')).toHaveAttribute('src', 'blob:fox');
});
