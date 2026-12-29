import { expect, it } from 'vitest';
import { createArchiveZipFromData } from '../exportArchive';
import { readOrganizedGlitterArchive } from '../importArchive';
import { validateArchiveManifest } from '../archiveManifest';

it('round trips older unclassified days and both crafts without leaking owner IDs', async () => {
  const day = '2024-02-29';
  const { blob } = await createArchiveZipFromData({
    projects: [
      {
        id: 'kit',
        title: 'Sun',
        status: 'stash',
        userId: 'previous-owner',
        createdAt: '',
        updatedAt: '',
      },
    ],
    projectProgressNotes: [],
    coloringBooks: [],
    coloringPagesByBookId: {},
    coloringMediums: [],
    coloringPageProgressNotes: [],
    craftingDays: [
      { day, craft: 'diamond', projects: ['kit'], pages: [] },
      { day, craft: 'coloring', projects: [], pages: [] },
      { day: '2020-01-01', craft: '', projects: [], pages: [] },
    ],
  });
  const { manifest } = await readOrganizedGlitterArchive(new File([blob], 'backup.zip'));
  expect(manifest.craftingDays).toEqual([
    { day, craft: 'diamond', memberRefs: ['project:kit'] },
    { day, craft: 'coloring', memberRefs: [] },
    { day: '2020-01-01', craft: '', memberRefs: [] },
  ]);
  expect(() =>
    validateArchiveManifest({
      ...manifest,
      craftingDays: [{ day, craft: 'coloring', memberRefs: ['project:kit'] }],
    })
  ).toThrow(/crafting day/i);
});
