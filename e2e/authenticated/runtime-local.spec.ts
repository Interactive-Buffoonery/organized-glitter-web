import { readFile } from 'node:fs/promises';
import { expect, test, type Request } from '@playwright/test';
import JSZip from 'jszip';
import PocketBase from 'pocketbase';
import { assertLocalE2ETargets } from '../fixtures/local-safety';

test('find a kit, save a note and import photos across review layouts', async ({
  page,
  baseURL,
}, info) => {
  const pocketBaseUrl = process.env.VITE_POCKETBASE_URL;
  assertLocalE2ETargets({ appUrl: baseURL, pocketBaseUrl, specName: 'Runtime workflows' });
  const pb = new PocketBase(pocketBaseUrl);
  const { record } = await pb
    .collection('users')
    .authWithPassword(process.env.E2E_TEST_EMAIL!, process.env.E2E_TEST_PASSWORD!);
  expect(record.id).toBe('localuser000001');
  const title = 'Woodland ' + Date.now();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const project = await pb.collection('projects').create({
    user: record.id,
    title,
    status: 'stash',
    kit_category: 'full',
  });
  const notes = () =>
    pb.collection('progress_notes').getFullList({
      filter: pb.filter('project = {:id}', { id: project.id }),
    });
  const capture = async (name: string) =>
    info.attach(name, {
      body: await page.screenshot({ animations: 'disabled' }),
      contentType: 'image/png',
    });
  try {
    await page.goto('/notes');
    await page.getByRole('button', { name: 'Add note', exact: true }).click();
    const search = page.getByRole('searchbox', { name: 'Search kits and pages' });
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Local Active Kit', { exact: true })).toBeVisible();
    const requests: string[] = [];
    const recordSearch = (request: Request) => {
      const url = new URL(request.url());
      const collection = url.pathname.match(
        /collections\/(projects|coloring_pages)\/records$/
      )?.[1];
      if (collection && url.searchParams.get('filter')?.includes('~')) requests.push(collection);
    };
    page.on('request', recordSearch);
    await search.pressSequentially('woodland', { delay: 35 });
    const target = dialog.getByRole('button', { name: new RegExp(title) });
    await expect(target).toBeVisible();
    page.off('request', recordSearch);
    expect(requests.sort()).toStrictEqual(['coloring_pages', 'projects']);
    await capture('Search result');
    await target.click();
    const caption = 'Finished the first section';
    await dialog.getByRole('textbox', { name: 'Progress note content' }).fill(caption);
    await dialog.getByRole('button', { name: 'Add note', exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByText(caption, { exact: true })).toBeVisible();
    expect((await notes()).map(note => note.content)).toStrictEqual([caption]);

    const zip = new JSZip();
    const photoCaption = 'Progress from the archive';
    zip.file(
      'photos/detail.jpg',
      await readFile('scripts/fixtures/example-library/design-page-1.jpg')
    );
    zip.file('photos/' + project.id + '.jpg', await readFile('e2e/fixtures/portrait-cover.jpg'));
    zip.file(
      'photo-import.json',
      JSON.stringify({
        files: [
          {
            path: 'PHOTOS\\DETAIL.JPG',
            targetRef: 'project:localproject003',
            targetType: 'project-progress-note',
            note: photoCaption,
          },
        ],
      })
    );
    await page.goto('/profile?tab=data');
    const lookup = page.waitForRequest(request => {
      const url = new URL(request.url());
      return (
        url.pathname.endsWith('/projects/records') && url.searchParams.get('sort') === '-updated'
      );
    });
    await page.getByLabel('Bulk photo ZIP file').setInputFiles({
      name: 'review.zip',
      mimeType: 'application/zip',
      buffer: await zip.generateAsync({ type: 'nodebuffer' }),
    });
    await expect(page.getByText(/2 photos ready for review/i)).toBeVisible();
    const query = new URL((await lookup).url()).searchParams;
    expect(query.get('expand')).toBeNull();
    expect(query.get('fields')?.split(',').sort()).toStrictEqual([
      'created',
      'id',
      'image',
      'status',
      'title',
      'updated',
      'user',
    ]);
    const records = page.getByLabel('Target record');
    await expect(records).toHaveCount(2);
    const detail = page
      .getByRole('row')
      .filter({ hasText: 'detail.jpg' })
      .getByLabel('Target record');
    await expect(detail).toHaveValue('localproject003');
    await expect(
      page
        .getByRole('row')
        .filter({ hasText: project.id + '.jpg' })
        .getByLabel('Target record')
    ).toHaveValue(project.id);
    await detail.selectOption(project.id);
    await detail.scrollIntoViewIfNeeded();
    await capture('Desktop review');
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(page.getByRole('row', { includeHidden: true })).toHaveCount(0);
    const card = page
      .getByRole('article')
      .filter({ hasText: 'detail.jpg', hasNot: page.getByRole('article') });
    await expect(card.getByLabel('Target record')).toHaveValue(project.id);
    await expect(records).toHaveCount(2);
    await card.scrollIntoViewIfNeeded();
    await capture('Phone review');
    await page.getByRole('button', { name: 'Import confirmed photos' }).click();
    await expect(
      page.getByText('2 imported, 0 skipped, 0 failed, 1 progress notes created, 0 overwrites.')
    ).toBeVisible();
    await page.goto('/projects/' + project.id);
    await page.reload();
    await expect(page.getByText(photoCaption, { exact: true })).toBeVisible();
    await expect(page.getByText(caption, { exact: true })).toBeVisible();
    const saved = await notes();
    expect(saved).toHaveLength(2);
    expect(saved.find(note => note.content === photoCaption)?.image).toMatch(/\.jpe?g$/i);
    expect((await pb.collection('projects').getOne(project.id)).image).toMatch(/\.jpe?g$/i);
    const cover = page.getByRole('img', { name: title, exact: true });
    const progress = page.getByRole('img', { name: /^Progress photo from/ });
    for (const photo of [cover, progress]) {
      await photo.scrollIntoViewIfNeeded();
      await expect(photo).toBeVisible();
      await expect
        .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
    }
    await capture('Persisted notes');
    expect(errors).toStrictEqual([]);
    await info.attach('Runtime evidence', {
      contentType: 'application/json',
      body: JSON.stringify(
        {
          requests,
          projectFields: query.get('fields'),
          notes: saved.length,
          decodedPhotos: await Promise.all(
            [cover, progress].map(photo =>
              photo.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
            )
          ),
        },
        null,
        2
      ),
    });
  } finally {
    for (const note of await notes()) await pb.collection('progress_notes').delete(note.id);
    await pb.collection('projects').delete(project.id);
  }
});
