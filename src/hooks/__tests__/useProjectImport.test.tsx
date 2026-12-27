import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createProject: vi.fn(),
  getLibraryMatchFields: vi.fn(),
  createTag: vi.fn(),
  notify: vi.fn(),
  listUserTags: vi.fn(),
}));

vi.mock('@/services/auth', () => ({
  isAuthenticated: () => true,
  getCurrentUser: () => ({ id: 'user-1' }),
}));
vi.mock('@/hooks/useImportCreateProject', () => ({
  useImportCreateProject: () => ({ createProject: mocks.createProject }),
}));
vi.mock('@/services/pocketbase/projects.service', () => ({
  projectsService: { getLibraryMatchFields: mocks.getLibraryMatchFields },
}));
vi.mock('@/services/pocketbase/importTags.service', () => ({
  ImportTagsService: {
    listUserTags: mocks.listUserTags,
    slugExists: vi.fn(async () => false),
    createTag: mocks.createTag,
  },
}));
vi.mock('@/lib/notifications', () => ({ notify: mocks.notify }));
vi.mock('@/features/import-export/importExportTelemetry', () => ({
  captureImportExportEvent: vi.fn(),
  captureImportExportException: vi.fn(),
  getDurationMs: vi.fn(() => 0),
  getImportExportStatus: vi.fn(() => 'success'),
}));
vi.mock('@/features/import-export/archive/importInvalidation', () => ({
  invalidateImportExportQueries: vi.fn(async () => undefined),
  refreshImportExportQueriesBestEffort: vi.fn(async () => undefined),
}));

import { captureImportExportEvent } from '@/features/import-export/importExportTelemetry';
import { useProjectImport } from '@/hooks/useProjectImport';
import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

const importCsv = async (csv: string) => {
  const { result } = renderHook(() => useProjectImport(), { wrapper });
  await act(async () => {
    await result.current.importProjectsFromCSV(
      new File([csv], 'projects.csv', { type: 'text/csv' })
    );
  });
  return result.current.importStats;
};

async function importTag(...tagNames: string[]) {
  await importCsv(`Title,Tags\nGalaxy Cat,${tagNames.join(';')}\n`);
  return mocks.createProject.mock.calls[0]?.[0]?.tagIds;
}

const shortenedTitle = `${'x'.repeat(197)}...`;

const importedTitles = () => mocks.createProject.mock.calls.map(([project]) => project.title);

describe('Organized Glitter CSV import', () => {
  afterEach(clearTestSession);

  beforeEach(() => {
    vi.clearAllMocks();
    signInForTest('user-1');
    mocks.createProject.mockResolvedValue({ id: 'created' });
    mocks.listUserTags.mockResolvedValue([]);
    mocks.createTag.mockImplementation(async ({ name }) => ({ id: `tag-${name}`, name }));
    mocks.getLibraryMatchFields.mockResolvedValue([]);
  });

  it('reports a rejected CSV without sending the unrecognized header or cell data', async () => {
    await importCsv('Private column,Notes\nPrivate kit,Private note\n');
    expect(vi.mocked(captureImportExportEvent).mock.calls).toStrictEqual([
      ['import_started', { source: 'organized_csv' }],
      [
        'import_completed',
        {
          source: 'organized_csv',
          status: 'failed',
          reason: 'invalid_columns',
          errors: 1,
          duration_ms: 0,
        },
      ],
    ]);
  });

  it('skips rows that match a kit already in the library and reports them', async () => {
    mocks.getLibraryMatchFields.mockResolvedValue([
      { title: 'Galaxy Cat', company: 'Diamond Art Club' },
      { title: 'Moon Fox' },
    ]);

    const stats = await importCsv(
      'Title,Company\n' +
        '"  galaxy   CAT ",diamond art club\n' +
        'Galaxy Cat,Other Company\n' +
        'Moon Fox,\n' +
        'Sun Owl,Diamond Art Club\n'
    );

    expect(importedTitles()).toEqual(['Galaxy Cat', 'Sun Owl']);
    expect(stats).toMatchObject({ successful: 2, failed: 0, skipped: 2, total: 4 });
    expect(stats.skippedRows).toEqual([
      { row: 2, title: 'galaxy   CAT' },
      { row: 4, title: 'Moon Fox' },
    ]);
  });

  it('skips only as many copies as the library already holds', async () => {
    mocks.getLibraryMatchFields.mockResolvedValue([{ title: 'Galaxy Cat' }]);

    const stats = await importCsv('Title\nGalaxy Cat\nGalaxy Cat\nGalaxy Cat\n');

    expect(importedTitles()).toEqual(['Galaxy Cat', 'Galaxy Cat']);
    expect(stats).toMatchObject({ successful: 2, skipped: 1 });
  });

  it('matches a long title against the shortened title already in the library', async () => {
    const longTitle = 'x'.repeat(240);
    mocks.getLibraryMatchFields.mockResolvedValue([{ title: shortenedTitle }]);

    const stats = await importCsv(`Title\n${longTitle}\n`);

    expect(mocks.createProject).not.toHaveBeenCalled();
    expect(stats).toMatchObject({ successful: 0, skipped: 1, validationIssues: [] });
  });

  it('reports a shortened title as a validation issue on its row', async () => {
    const longTitle = 'x'.repeat(240);

    const stats = await importCsv(`Title\nShort\n${longTitle}\n`);

    expect(importedTitles()[1]).toBe(shortenedTitle);
    expect(stats.validationIssues).toEqual([
      expect.objectContaining({
        row: 3,
        field: 'title',
        message: 'Title shortened to the 200 character limit.',
      }),
    ]);
  });

  it('matches a long title against the full title already in the library', async () => {
    const longTitle = 'x'.repeat(220);
    mocks.getLibraryMatchFields.mockResolvedValue([{ title: longTitle }]);

    const stats = await importCsv(`Title\n${longTitle}\n`);

    expect(mocks.createProject).not.toHaveBeenCalled();
    expect(stats).toMatchObject({ successful: 0, skipped: 1 });
  });

  it('treats the company "other" as no company, the way it is saved', async () => {
    mocks.getLibraryMatchFields.mockResolvedValue([{ title: 'Galaxy Cat' }, { title: 'Moon Fox' }]);

    const stats = await importCsv('Title,Company\nGalaxy Cat,other\nMoon Fox,\n');

    expect(mocks.createProject).not.toHaveBeenCalled();
    expect(stats).toMatchObject({ skipped: 2 });
  });

  it('reuses a tag created at the same moment when its create is rejected', async () => {
    mocks.listUserTags
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ id: 'tag-cats', name: 'cats' }]);
    mocks.createTag.mockRejectedValue(new Error('A tag named "cats" already exists.'));

    expect(await importTag('CATS')).toStrictEqual(['tag-cats']);
  });

  it('attaches the exact spelling when legacy case duplicates exist', async () => {
    mocks.listUserTags.mockResolvedValue([
      { id: 'tag-cats', name: 'cats' },
      { id: 'tag-capital-cats', name: 'Cats' },
    ]);

    expect(await importTag('cats')).toStrictEqual(['tag-cats']);
    expect(mocks.createTag).not.toHaveBeenCalled();
  });

  it('links a tag once when a row lists it in two spellings', async () => {
    mocks.listUserTags.mockResolvedValue([{ id: 'tag-cats', name: 'cats' }]);

    expect(await importTag('cats', 'CATS')).toStrictEqual(['tag-cats']);
  });

  it('reuses and deduplicates tags only for rows that will be imported', async () => {
    mocks.getLibraryMatchFields.mockResolvedValue([{ title: 'Galaxy Cat' }]);
    mocks.listUserTags.mockResolvedValue([{ id: 'tag-cats', name: 'Cats' }]);

    await importCsv('Title,Tags\nGalaxy Cat,Skipped Tag\nSun Owl,CATS; cats; New Tag; new tag\n');

    expect(mocks.createTag.mock.calls.map(([tag]) => tag.name)).toEqual(['New Tag']);
    expect(mocks.createProject).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Sun Owl', tagIds: ['tag-cats', 'tag-New Tag'] }),
      expect.objectContaining({ accountId: 'user-1' })
    );
  });

  it('creates no tags when the library lookup fails', async () => {
    mocks.getLibraryMatchFields.mockRejectedValue(new Error('offline'));

    await importCsv('Title,Tags\nSun Owl,New Tag\n');

    expect(mocks.createTag).not.toHaveBeenCalled();
    expect(mocks.createProject).not.toHaveBeenCalled();
  });

  it('says plainly when every row was already in the library', async () => {
    mocks.getLibraryMatchFields.mockResolvedValue([{ title: 'Galaxy Cat' }]);

    await importCsv('Title\nGalaxy Cat\n');

    expect(mocks.notify).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Skipped 1 row already in your library.' })
    );
  });

  it('skips tag work when every row is already in the library', async () => {
    mocks.getLibraryMatchFields.mockResolvedValue([{ title: 'Galaxy Cat' }]);
    mocks.listUserTags.mockRejectedValue(new Error('offline'));

    const stats = await importCsv('Title,Tags\nGalaxy Cat,Old Tag\n');

    expect(mocks.listUserTags).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Import failed' })
    );
    expect(stats).toMatchObject({ skipped: 1, errors: [] });
  });

  it('reports the current file’s mapped columns on the first import', async () => {
    await importCsv('Title,Company,Artist\nSky,Acme,Lee');
    expect(mocks.notify).toHaveBeenLastCalledWith(
      expect.objectContaining({ description: expect.stringContaining('Mapped 3 CSV columns') })
    );
  });

  it('reports failed links separately from corrections', async () => {
    mocks.listUserTags.mockResolvedValue([{ id: 'tag-blue', name: 'Blue' }]);
    mocks.createProject.mockResolvedValue({
      tagImportResult: { failedTags: 1, totalTags: 1, errors: ['offline'] },
    });
    const stats = await importCsv('Title,Tags\nSky,Blue');
    expect(stats.tagWarnings).toStrictEqual(['Project "Sky": offline']);
    const { description } = mocks.notify.mock.lastCall![0];
    expect(description).toMatch(/tag warnings/i);
    expect(description).not.toContain('corrected');
  });

  it('returns failure for retry when all writes fail', async () => {
    mocks.createProject.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useProjectImport(), { wrapper });
    await act(async () => {
      expect(
        await result.current.importProjectsFromCSV(
          new File(['Title,Company\nSky,Acme'], 'projects.csv', { type: 'text/csv' })
        )
      ).toBe(false);
    });
    expect(mocks.notify).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'error' }));
  });

  it('reports both invalid values on their source row', async () => {
    const stats = await importCsv('Title,Status,Type of Kit\nSky,unknown,medium');
    expect(
      stats.validationIssues.map(({ field, originalValue, row }) => [field, originalValue, row])
    ).toStrictEqual([
      ['status', 'unknown', 2],
      ['kit_category', 'medium', 2],
    ]);
  });

  it('keeps full-length notes and reports the materials that did not fit', async () => {
    const notes = 'x'.repeat(1000);
    const stats = await importCsv(
      `Title,General Notes,Canvas Type,Drill Type\nSky,${notes},Cotton,Resin`
    );
    expect(mocks.createProject).toHaveBeenCalledWith(
      expect.objectContaining({ generalNotes: notes }),
      expect.objectContaining({ accountId: 'user-1' })
    );
    expect(stats.validationIssues).toMatchObject([
      {
        row: 2,
        field: 'generalNotes',
        message: expect.stringMatching(/did not fit.*Cotton.*Resin/),
      },
    ]);
  });

  it('says materials were added to notes only for projects that saved', async () => {
    mocks.createProject.mockRejectedValueOnce(new Error('Save failed'));
    const stats = await importCsv('Title,Canvas Type\nSky,Cotton\nSea,Linen');
    expect(mocks.createProject).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Sea', generalNotes: 'Canvas type: Linen' }),
      expect.anything()
    );
    expect(stats.validationIssues).toMatchObject([
      { row: 3, message: expect.stringMatching(/imported into your general note field.*Linen/) },
    ]);
  });
});
