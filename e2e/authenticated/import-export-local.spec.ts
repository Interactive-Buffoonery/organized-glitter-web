import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import type PocketBase from 'pocketbase';

import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient, deleteRecord } from '../fixtures/local-client';
import { assertLocalE2ETargets } from '../fixtures/local-safety';

type ProjectRecord = {
  id: string;
  title: string;
  image?: string;
  status?: string;
  date_purchased?: string;
};

type ProgressNoteRecord = {
  id: string;
  project: string;
  image?: string;
  content?: string;
};

type TestFiles = {
  organizedCsvPath: string;
  dacCsvPath: string;
  photoZipPath: string;
};

const rootDir = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const fixtureDir = path.join(rootDir, 'e2e', 'fixtures', 'import-export');
const portraitFixture = path.join(rootDir, 'e2e', 'fixtures', 'portrait-cover.jpg');
const testEnv = process.env;
const pocketBaseUrl = testEnv.VITE_POCKETBASE_URL ?? 'http://localhost:8090';
const appUrl = testEnv.E2E_APP_URL ?? 'http://localhost:3000';
const runPrefix = `E2E Import Export ${Date.now()}`;
const runSlug = runPrefix.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const organizedTitle = `${runPrefix} Organized CSV Project`;
const dacFoxTitle = `${runPrefix} DAC Fox`;
const dacMoonTitle = `${runPrefix} DAC Moon`;

const fillTemplate = async (filename: string) => {
  const template = await readFile(path.join(fixtureDir, filename), 'utf8');
  return template.replaceAll('{{RUN_PREFIX}}', runPrefix).replaceAll('{{RUN_SLUG}}', runSlug);
};

const makeTestFiles = async (dir: string): Promise<TestFiles> => {
  const [organizedCsv, dacCsv, photoManifest, imageBytes] = await Promise.all([
    fillTemplate('organized-projects.csv'),
    fillTemplate('dac-orders.csv'),
    fillTemplate('photo-import.json'),
    readFile(portraitFixture),
  ]);

  const organizedCsvPath = path.join(dir, 'organized-projects.csv');
  const dacCsvPath = path.join(dir, 'dac-orders.csv');
  const photoZipPath = path.join(dir, 'photo-import.zip');
  const zip = new JSZip();

  zip.file('photo-import.json', photoManifest);
  zip.file('photos/cover.jpg', imageBytes);
  zip.file('photos/progress.jpg', imageBytes);
  zip.file('photos/unmatched.jpg', imageBytes);

  await Promise.all([
    writeFile(organizedCsvPath, organizedCsv),
    writeFile(dacCsvPath, dacCsv),
    writeFile(photoZipPath, await zip.generateAsync({ type: 'nodebuffer' })),
  ]);

  return { organizedCsvPath, dacCsvPath, photoZipPath };
};

const listAll = async <T extends { id: string }>(
  pb: PocketBase,
  collection: string,
  filter: string
) => {
  return pb.collection(collection).getFullList<T>({ filter });
};

const cleanupRunRecords = async (pb: PocketBase) => {
  const userId = pb.authStore.record?.id;
  if (!userId) return;

  await deleteRunProjectsOnly(pb);

  const namedCollections = ['tags', 'companies', 'artists'];
  for (const collection of namedCollections) {
    const records = await listAll<{ id: string }>(
      pb,
      collection,
      pb.filter('user = {:userId} && name ~ {:prefix}', { userId, prefix: runPrefix })
    );
    for (const record of records) await deleteRecord(pb, collection, record.id);
  }
};

const getProjectByTitle = async (pb: PocketBase, title: string) => {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error('Missing authenticated user for project lookup.');
  return pb.collection('projects').getFirstListItem<ProjectRecord>(
    pb.filter('user = {:userId} && title = {:title}', {
      userId,
      title,
    })
  );
};

const getProjectsByPrefix = async (pb: PocketBase) => {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error('Missing authenticated user for project lookup.');
  return listAll<ProjectRecord>(
    pb,
    'projects',
    pb.filter('user = {:userId} && title ~ {:prefix}', { userId, prefix: runPrefix })
  );
};

const getProgressNotes = async (pb: PocketBase, projectId: string) => {
  return listAll<ProgressNoteRecord>(
    pb,
    'progress_notes',
    pb.filter('project = {:projectId}', { projectId })
  );
};

const deleteRunProjectsOnly = async (pb: PocketBase) => {
  const projects = await getProjectsByPrefix(pb);
  for (const project of projects) {
    const notes = await getProgressNotes(pb, project.id);
    for (const note of notes) await deleteRecord(pb, 'progress_notes', note.id);
    const projectTags = await listAll<{ id: string }>(
      pb,
      'project_tags',
      pb.filter('project = {:projectId}', { projectId: project.id })
    );
    for (const projectTag of projectTags) await deleteRecord(pb, 'project_tags', projectTag.id);
    await deleteRecord(pb, 'projects', project.id);
  }
};

const openDataSettings = async (page: Page) => {
  await page.goto('/profile?tab=data');
  await expect(page.getByRole('tab', { name: 'Data', selected: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('region', { name: 'Import' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Restore archive' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Export' })).toBeVisible();
};

const expectDownloadedArchiveContents = async (archivePath: string) => {
  const zip = await JSZip.loadAsync(await readFile(archivePath));
  const files = Object.keys(zip.files);
  expect(files).toContain('manifest.json');
  expect(files).toContain('diamond-projects.csv');
  expect(files).toContain('coloring-books.csv');
  expect(files).toContain('coloring-pages.csv');
  expect(files.some(file => file.startsWith('photos/'))).toBe(true);

  const manifestText = await zip.file('manifest.json')?.async('string');
  expect(manifestText).toBeTruthy();
  const manifest = JSON.parse(manifestText ?? '{}') as {
    diamondProjects?: Array<{ title: string }>;
  };
  expect(manifest.diamondProjects?.some(project => project.title === organizedTitle)).toBe(true);
};

const expectImportExportData = async (pb: PocketBase) => {
  const projects = await getProjectsByPrefix(pb);
  expect(projects.map(project => project.title)).toEqual(
    expect.arrayContaining([organizedTitle, dacFoxTitle, dacMoonTitle])
  );

  const organizedProject = await getProjectByTitle(pb, organizedTitle);
  expect(organizedProject.image, 'bulk photo import added a project cover').toBeTruthy();
  const notes = await getProgressNotes(pb, organizedProject.id);
  expect(
    notes.some(note => note.image),
    'bulk photo import added a progress note image'
  ).toBe(true);
  return projects.map(project => project.id).sort();
};

test.describe('local import/export workflows', () => {
  test.describe.configure({ timeout: 120_000 });

  let pb: PocketBase;
  let tempDir: string;

  test.beforeAll(async () => {
    assertLocalE2ETargets({
      appUrl,
      pocketBaseUrl,
      specName: 'Local import/export workflows',
    });
    pb = await createClient(pocketBaseUrl, 'import/export E2E tests');
  });

  test.beforeEach(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'og-import-export-e2e-'));
    await cleanupRunRecords(pb);
  });

  test.afterEach(async () => {
    await cleanupRunRecords(pb);
    await rm(tempDir, { recursive: true, force: true });
  });

  test('links coloring CSV results to the saved book and updated page', async ({ page }) => {
    await page.clock.install();
    const title = runPrefix + ' Woodland Walk';
    const upload = async (csv: string) => {
      await page.getByLabel('Coloring CSV', { exact: true }).setInputFiles({
        name: 'coloring.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csv),
      });
    };
    await page.goto('/profile?tab=data');
    try {
      await upload(`Book Title,Page Number\n${title},2\n${title},3`);
      await expect(
        page.getByText(
          "Pages 2 and 3 can't be updated as we couldn't find the coloring book in your library."
        )
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Choose books CSV' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Import 0 rows' })).toHaveCount(0);
      await upload(`Title,Total Pages\n${title},3`);
      await page.getByRole('button', { name: 'Add 1 book', exact: true }).click();
      await page.getByRole('button', { name: 'View imported books' }).click();
      const book = await pb
        .collection('coloring_books')
        .getFirstListItem(pb.filter('title = {:title}', { title }));
      await expect(page.getByRole('link', { name: title })).toHaveAttribute(
        'href',
        '/coloring/' + book.id
      );
      await upload(
        `Book Title,Page Number,Status\n${title},3,in_progress\nMissing ${title},1,in_progress`
      );
      await expect(page.getByText(/Status → In progress/)).toBeVisible();
      await page.getByRole('button', { name: 'Update 1 page', exact: true }).click();
      await page.getByRole('button', { name: 'View imported pages' }).click();
      const saved = await pb
        .collection('coloring_pages')
        .getFirstListItem(pb.filter('book = {:book} && page_number = 3', { book: book.id }));
      await page.getByRole('link', { name: title + ', page 3' }).click();
      await expect(page).toHaveURL(new RegExp('/coloring/' + book.id + '/pages/' + saved.id));
      await expect(page.getByRole('heading', { name: 'Page 3', exact: true })).toBeVisible();
      await page.clock.fastForward(11 * 60 * 1000);
      await page.goBack();
      await expect(page.getByRole('link', { name: title + ', page 3' })).toBeInViewport();
    } finally {
      const books = await pb
        .collection('coloring_books')
        .getFullList({ filter: pb.filter('title = {:title}', { title }) });
      for (const book of books) await deleteRecord(pb, 'coloring_books', book.id);
    }
  });

  test('imports CSV and DAC data, attaches bulk photos, exports and restores an archive', async ({
    browser,
    page,
  }) => {
    const files = await makeTestFiles(tempDir);
    await page.goto('/import');
    await expect(page).toHaveURL(/\/profile\?tab=data/);
    await openDataSettings(page);

    await page.getByLabel('Organized Glitter CSV file').setInputFiles(files.organizedCsvPath);
    await expect(page.getByText('organized-projects.csv')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Import CSV$/ })).toBeEnabled();
    await page.getByRole('button', { name: /^Import CSV$/ }).click();
    await expect(page.getByText(/Imported 1, failed 0/i)).toBeVisible({ timeout: 30_000 });

    await page.getByLabel('Diamond Art Club CSV file').setInputFiles(files.dacCsvPath);
    await expect(page.getByText('dac-orders.csv')).toBeVisible();
    await expect(page.getByText(/2 projects parsed/i)).toBeVisible();
    await expect(page.getByText(dacFoxTitle)).toBeVisible();
    await page.getByRole('button', { name: 'Import DAC projects' }).click();
    await expect(page.getByRole('heading', { name: 'DAC import complete' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/Imported 2, failed 0/i)).toBeVisible();

    await page.getByLabel('Bulk photo ZIP file').setInputFiles(files.photoZipPath);
    await expect(page.getByText(/3 photos ready for review/i)).toBeVisible({ timeout: 30_000 });
    // Desktop uses a table; phones use review cards.
    for (const filename of ['cover.jpg', 'progress.jpg', 'unmatched.jpg']) {
      await expect(
        page.getByText(filename, { exact: true }).filter({ visible: true })
      ).toBeVisible();
    }
    await expect(page.getByText(/Included/).first()).toBeVisible();
    await expect(page.getByText(/Unmatched/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import confirmed photos' })).toBeEnabled();
    await page.getByRole('button', { name: 'Import confirmed photos' }).click();
    await expect(page.getByRole('heading', { name: 'Bulk photo result' })).toBeVisible({
      timeout: 45_000,
    });
    await expect(
      page.getByText('2 imported, 1 skipped, 0 failed, 1 progress notes created, 0 overwrites.')
    ).toBeVisible();

    const originalIds = await expectImportExportData(pb);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download full backup' }).click();
    const download = await downloadPromise;
    const archivePath = path.join(tempDir, 'organized-glitter-export.zip');
    await download.saveAs(archivePath);
    await expect(page.getByRole('heading', { name: /Archive exported/i })).toBeVisible({
      timeout: 30_000,
    });
    await expectDownloadedArchiveContents(archivePath);
    const authenticatedStorageState = await page.context().storageState();

    await page.getByLabel('Archive ZIP file').setInputFiles(archivePath);
    await expect(page.getByText('organized-glitter-export.zip')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Import archive$/ })).toBeEnabled();
    await page.getByRole('button', { name: /^Import archive$/ }).click();
    await expect(page.getByRole('heading', { name: 'Archive import summary' })).toBeVisible({
      timeout: 45_000,
    });
    expect((await getProjectsByPrefix(pb)).map(project => project.id).sort()).toStrictEqual(
      originalIds
    );

    await deleteRunProjectsOnly(pb);
    const restoreContext = await browser.newContext({
      baseURL: appUrl,
      storageState: authenticatedStorageState,
    });
    try {
      const restorePage = await restoreContext.newPage();
      await openDataSettings(restorePage);
      await restorePage.getByLabel('Archive ZIP file').setInputFiles(archivePath);
      await restorePage.getByRole('button', { name: /^Import archive$/ }).click();
      await expect(
        restorePage.getByRole('heading', { name: 'Archive import summary' })
      ).toBeVisible({ timeout: 45_000 });
      const summary = restorePage.getByRole('group', { name: 'Archive import result' });
      for (const [label, value] of [
        ['Diamond projects created', '3'],
        ['Progress notes created', '1'],
        ['Photos imported', '2'],
      ]) {
        await expect(
          summary.getByRole('term').filter({ hasText: label }).locator('..').getByRole('definition')
        ).toHaveText(value);
      }
      await expectImportExportData(pb);
    } finally {
      await restoreContext.close();
    }
  });

  test('reviews same-day progress photos and retries only the failed note', async ({ page }) => {
    const project = await pb.collection('projects').create({
      user: pb.authStore.record!.id,
      title: `${runPrefix} Catch up`,
      status: 'progress',
      kit_category: 'full',
    });
    const photos = ['design-page-1.jpg', 'design-page-2.jpg'].map(name =>
      path.join(rootDir, 'scripts/fixtures/example-library', name)
    );
    let attempts = 0;
    // Lose the first acknowledgement and its verification read, then fail the second upload.
    await page.route('**/api/collections/progress_notes/records?*', route =>
      attempts === 1 ? route.abort() : route.continue()
    );
    await page.route('**/api/collections/progress_notes/records', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      attempts++;
      if (attempts === 1) expect((await route.fetch()).ok()).toBe(true);
      if (attempts <= 2) return route.abort();
      return route.continue();
    });
    await page.goto(`/projects/${project.id}`);
    const review = async () => {
      await page.getByRole('button', { name: 'Import photos' }).click();
      await page.getByLabel('Choose progress photos').setInputFiles([...photos, photos[0]]);
    };
    const dialog = page.getByRole('dialog', { name: 'Import progress photos' });
    await review();
    await expect(dialog.getByText(/duplicate/i)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(await getProgressNotes(pb, project.id)).toHaveLength(0);
    await review();
    await expect(dialog.getByText(/Check the date/)).toHaveCount(2);
    await dialog.getByLabel('Caption (optional)').first().fill('First row');
    await dialog.getByRole('button', { name: 'Save 2 photos' }).click();
    const retry = dialog.getByRole('button', { name: 'Retry 2 photos' });
    await expect(retry).toBeEnabled();
    await expect(dialog.getByLabel('Caption (optional)').first()).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Remove design-page-1.jpg' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Remove design-page-2.jpg' })).toBeEnabled();
    await retry.click();
    await expect(dialog.getByText('2 saved', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('First row', { exact: true })).toBeVisible();
    await page.reload();
    await review();
    await expect(dialog.getByText(/already imported/).first()).toBeVisible();
    expect(attempts).toBe(3);
    const notes = await getProgressNotes(pb, project.id);
    expect(notes.filter(note => note.image)).toHaveLength(2);
  });

  test('restores missing same-day progress photos once when replaying an export', async ({
    page,
    browser,
  }) => {
    const user = pb.authStore.record!.id;
    const project = await pb.collection('projects').create({
      user,
      title: `${runPrefix} Journal`,
      status: 'progress',
      kit_category: 'full',
    });
    const photos = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d')!;
      return ['red', 'blue', 'green'].map(color => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 64, 64);
        return canvas.toDataURL().split(',')[1];
      });
    });
    const save = (photo: number, content = '') =>
      pb.collection('progress_notes').create({
        user,
        project: project.id,
        date: '2026-10-01',
        content,
        image: new File([Buffer.from(photos[photo], 'base64')], 'photo.png', { type: 'image/png' }),
      });
    await save(0);
    await save(0);
    await save(1);
    await save(1, 'Café');
    await save(1, 'Partial');
    await openDataSettings(page);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download full backup' }).click();
    const archive = path.join(tempDir, 'journal.zip');
    await (await download).saveAs(archive);
    const storageState = await page.context().storageState();

    // A ZIP missing the images still points to the original captioned photos.
    const incomplete = await JSZip.loadAsync(await readFile(archive));
    incomplete.remove('photos');
    const partialArchive = path.join(tempDir, 'incomplete.zip');
    await writeFile(partialArchive, await incomplete.generateAsync({ type: 'nodebuffer' }));
    const restore = async (target: Page, file: string) => {
      await target.getByLabel('Archive ZIP file').setInputFiles(file);
      await target.getByRole('button', { name: 'Import archive' }).click();
      await expect(target.getByRole('heading', { name: 'Archive import summary' })).toBeVisible({
        timeout: 45_000,
      });
    };
    await restore(page, partialArchive);
    expect
      .soft((await getProgressNotes(pb, project.id)).filter(note => !note.image))
      .toStrictEqual([]);

    // A previous partial restore assigned new IDs. Only one red photo and the caption match.
    for (const note of await getProgressNotes(pb, project.id)) {
      await pb.collection('progress_notes').delete(note.id);
    }
    await save(0);
    await save(2);
    await save(1, '  Café  ');
    await save(1, 'café');
    await save(1, 'Cafe');

    // Deliver the first upload twice, as when a browser retries a lost response.
    let replayed = false;
    await page.route('**/api/collections/progress_notes/records', async route => {
      if (!replayed && route.request().method() === 'POST') {
        const saved = await route.fetch();
        expect(saved.ok()).toBe(true);
        replayed = true;
      }
      await route.continue();
    });

    const expectPhotoRestore = async (target: Page, created: number) => {
      const summary = target.getByRole('group', { name: 'Archive import result' });
      for (const label of ['Progress notes created', 'Photos imported']) {
        const term = summary.getByRole('term').filter({ hasText: label });
        if (created === 0) await expect(term).toHaveCount(0);
        else await expect(term.locator('..').getByRole('definition')).toHaveText(String(created));
      }
      if (created === 0) await expect(summary.getByText('Nothing new to add.')).toBeVisible();
    };

    for (const created of [3, 1, 0]) {
      await page.reload();
      await restore(page, archive);
      await expectPhotoRestore(page, created);
      const notes = await getProgressNotes(pb, project.id);
      expect(notes.filter(note => note.image && !note.content)).toHaveLength(4);
      expect(
        notes
          .filter(note => note.content && note.image)
          .map(note => note.content?.trim())
          .sort()
      ).toStrictEqual(['Cafe', 'Café', created === 0 ? 'Edited' : 'Partial', 'café']);

      // Older restores could save just the caption under the full note's restore ID.
      if (created === 3) {
        const partial = notes.find(note => note.content === 'Partial')!;
        await pb.collection('progress_notes').update(partial.id, { image: null });
      } else if (created === 1) {
        const captions = notes.filter(note => note.content === 'Partial' && !note.image);
        expect(captions).toHaveLength(1);
        const recovered = notes.find(note => note.content === 'Partial' && note.image)!;
        await pb.collection('progress_notes').update(recovered.id, { content: 'Edited' });
        await pb.collection('progress_notes').delete(captions[0].id);
      }
    }
    expect(replayed).toBe(true);

    // A new browser has no checkpoint linking the archive to the renamed kit.
    await pb.collection('projects').update(project.id, { title: `${runPrefix} Renamed` });
    const other = await browser.newContext({ baseURL: appUrl, storageState });
    try {
      const target = await other.newPage();
      await openDataSettings(target);
      for (const created of [5, 0]) {
        await restore(target, archive);
        const copy = await getProjectByTitle(pb, project.title);
        expect((await getProgressNotes(pb, copy.id)).filter(note => note.image)).toHaveLength(5);
        await expectPhotoRestore(target, created);
        await target.reload();
      }
    } finally {
      await other.close();
    }
  });

  test('warns about an impossible CSV date and saves the project without it', async ({ page }) => {
    const title = `${runPrefix} Impossible Date`;
    const csvPath = path.join(tempDir, 'impossible-date.csv');
    await writeFile(csvPath, `Title,Status,Date Purchased\n"${title}",stash,2/30/26\n`);

    await openDataSettings(page);
    await page.getByLabel('Organized Glitter CSV file').setInputFiles(csvPath);
    await page.getByRole('button', { name: /^Import CSV$/ }).click();

    await expect(page.getByText(/Imported 1, failed 0/i)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Row 2, datePurchased: Invalid date/)).toBeVisible();
    const project = await getProjectByTitle(pb, title);
    expect(project).toMatchObject({ title, status: 'stash' });
    expect(project.date_purchased ?? '').toBe('');
  });

  test('skips CSV rows that are already in the library', async ({ page }) => {
    const title = `${runPrefix} Re-import`;
    const csvPath = path.join(tempDir, 're-import.csv');
    await writeFile(csvPath, `Title,Company\n"${title}",Acme\n`);

    await openDataSettings(page);
    await page.getByLabel('Organized Glitter CSV file').setInputFiles(csvPath);
    await page.getByRole('button', { name: /^Import CSV$/ }).click();
    await expect(page.getByText(/Imported 1, failed 0/i)).toBeVisible({ timeout: 30_000 });

    await page.getByLabel('Organized Glitter CSV file').setInputFiles(csvPath);
    await page.getByRole('button', { name: /^Import CSV$/ }).click();
    await expect(page.getByText(/Imported 0, failed 0.*skipped 1/i)).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(`Row 2, ${title}`)).toBeVisible();
    expect(await getProjectsByPrefix(pb)).toHaveLength(1);
  });

  test('reports a CSV title shortened to the length limit', async ({ page }) => {
    const longTitle = `${runPrefix} ${'Sparkling Galaxy Canvas '.repeat(12)}`.slice(0, 240);
    const csvPath = path.join(tempDir, 'long-title.csv');
    await writeFile(csvPath, `Title\n"${longTitle}"\n`);

    await openDataSettings(page);
    await page.getByLabel('Organized Glitter CSV file').setInputFiles(csvPath);
    await page.getByRole('button', { name: /^Import CSV$/ }).click();

    await expect(page.getByText(/Imported 1, failed 0, validation issues 1/i)).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.getByText('Row 2, title: Title shortened to the 200 character limit.')
    ).toBeVisible();
    const [project] = await getProjectsByPrefix(pb);
    expect(project.title.length).toBeLessThanOrEqual(200);
    expect(longTitle.startsWith(project.title)).toBe(true);
  });
});
