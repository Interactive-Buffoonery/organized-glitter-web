import { expect, test, type Page } from '@playwright/test';
import PocketBase from 'pocketbase';
import { randomUUID } from 'node:crypto';
import { openAsBlob } from 'node:fs';

import { assertLocalE2ETargets } from '../fixtures/local-safety';

const pocketBaseUrl = process.env.VITE_POCKETBASE_URL ?? 'http://localhost:8090';
const appUrl = process.env.E2E_APP_URL ?? 'http://localhost:3000';
const email = process.env.E2E_TEST_EMAIL;
const password = process.env.E2E_TEST_PASSWORD;

interface ColoringBookRecord {
  id: string;
  title: string;
  total_pages: number;
  status: string;
}

interface ColoringPageRecord {
  id: string;
  page_number: number;
  started_at: string;
  completed_at: string;
  status: string;
}

const startedField = (page: Page) => page.locator('div.space-y-2:has(#coloring-page-started-at)');

const dismissToast = async (page: Page, title: string) => {
  const toast = page.locator('[data-sonner-toast]').filter({ hasText: title });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Close toast' }).click();
  await expect(toast).not.toBeVisible();
};

const hasColoringBookDraft = (page: Page, title: string) =>
  page.evaluate(expected => {
    return Object.keys(localStorage).some(key => {
      if (!key.startsWith('og:form-draft:v1:') || !key.endsWith(':coloring-book-new:new')) {
        return false;
      }
      try {
        const draft = JSON.parse(localStorage.getItem(key) ?? 'null') as {
          values?: { fields?: { title?: string } };
        } | null;
        return draft?.values?.fields?.title === expected;
      } catch {
        return false;
      }
    });
  }, title);

test.describe('coloring book UI creation', () => {
  test.use({ serviceWorkers: 'block' });

  const title = `Browser QA coloring book ${randomUUID()}`;
  let pb: PocketBase | undefined;
  let userId = '';
  let bookId: string | null = null;

  test.beforeAll(async () => {
    assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Coloring book UI creation' });
    if (!email || !password) {
      throw new Error('Missing E2E_TEST_EMAIL or E2E_TEST_PASSWORD for coloring book UI creation.');
    }

    pb = new PocketBase(pocketBaseUrl);
    await pb.collection('users').authWithPassword(email, password);
    userId = pb.authStore.record?.id ?? '';
    if (!userId) throw new Error('PocketBase did not return an authenticated E2E user.');
  });

  test.afterAll(async () => {
    if (!pb || !userId) return;

    const books = await pb.collection('coloring_books').getFullList<ColoringBookRecord>({
      filter: pb.filter('user = {:userId} && title = {:title}', { userId, title }),
    });
    for (const book of books) {
      try {
        await pb.collection('coloring_books').delete(book.id);
      } catch (error) {
        const status =
          typeof error === 'object' && error && 'status' in error ? error.status : null;
        if (status !== 404) throw error;
      }
    }
  });

  test('creates a book and edits an auto-generated page', async ({ page, browserName }) => {
    // WebKit runs both editor sizes and the page save within this test's total budget.
    if (browserName === 'webkit') test.setTimeout(60_000);
    if (!pb) throw new Error('PocketBase E2E client was not initialized.');

    await page.goto('/coloring/new');
    await expect(page.getByRole('textbox', { name: 'Title *', exact: true })).toBeVisible({
      timeout: 15_000,
    });

    const titleField = page.getByRole('textbox', { name: 'Title *', exact: true });
    const pageCount = page.getByRole('spinbutton', { name: 'Pages *' });
    await pageCount.fill('2');
    await page.getByRole('button', { name: 'Add book', exact: true }).click();
    await expect(titleField).toHaveAccessibleDescription('Title is required');
    await expect(titleField).toBeFocused();
    await expect(titleField).toBeInViewport({ ratio: 1 });
    await expect(pageCount).toHaveValue('2');

    await titleField.fill(title);
    await expect.poll(() => hasColoringBookDraft(page, title)).toBe(true);
    await page.getByRole('button', { name: 'Add book', exact: true }).click();

    await expect(page).toHaveURL(/\/coloring\/[a-z0-9]+$/, { timeout: 15_000 });
    bookId = new URL(page.url()).pathname.split('/').at(-1) ?? null;
    expect(bookId, 'created coloring book URL must contain its record ID').toBeTruthy();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(page.getByText('2 pages', { exact: true })).toBeVisible();

    await dismissToast(page, 'Coloring book added');

    for (const viewport of [
      { width: 1280, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.mouse.move(0, 0);
      await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 15_000 });
      await page.getByRole('button', { name: 'Edit coloring book' }).click();
      const editor = page.getByRole('dialog', { name: 'Edit coloring book' });
      await expect(editor).toBeVisible();
      await editor.getByLabel('Notes').fill(`Unsent note at ${viewport.width}`);

      let releaseSave: () => void = () => {};
      let saveStarted: () => void = () => {};
      const pendingSave = new Promise<void>(resolve => {
        releaseSave = resolve;
      });
      const started = new Promise<void>(resolve => {
        saveStarted = resolve;
      });
      const bookUpdateRoute = /\/api\/collections\/coloring_books\/records\/[^/]+\/?$/;
      await page.route(bookUpdateRoute, async route => {
        if (route.request().method() !== 'PATCH') return route.continue();
        saveStarted();
        await pendingSave;
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ code: 400, message: 'Save rejected', data: {} }),
        });
      });
      const unexpectedDialogs: string[] = [];
      const onDialog = (dialog: { message: () => string; dismiss: () => Promise<void> }) => {
        unexpectedDialogs.push(dialog.message());
        void dialog.dismiss();
      };
      page.on('dialog', onDialog);
      await editor.getByRole('button', { name: 'Save changes' }).click();
      await started;
      await page.keyboard.press('Escape');
      await page.mouse.click(10, 10);
      await page.evaluate(() => window.history.back());
      await expect(editor).toBeVisible();
      await expect(editor.getByLabel('Notes')).toHaveValue(`Unsent note at ${viewport.width}`);
      expect(unexpectedDialogs).toEqual([]);
      page.off('dialog', onDialog);
      releaseSave();
      await expect(editor.getByRole('button', { name: 'Save changes' })).toBeEnabled();
      await page.unroute(bookUpdateRoute);

      page.once('dialog', dialog => dialog.dismiss());
      await editor.getByRole('button', { name: 'Cancel' }).click();
      await expect(editor).toBeVisible();
      await expect(editor.getByLabel('Notes')).toHaveValue(`Unsent note at ${viewport.width}`);
      page.once('dialog', dialog => dialog.accept());
      await editor.getByRole('button', { name: 'Cancel' }).click();
      await expect(editor).toHaveCount(0);
      await dismissToast(page, 'Could not update coloring book');
    }

    const persistedBook = await pb.collection('coloring_books').getOne<ColoringBookRecord>(bookId!);
    expect(persistedBook).toMatchObject({ title, total_pages: 2 });
    await expect.poll(() => hasColoringBookDraft(page, title)).toBe(false);
    await page.goto('/coloring/new');
    await expect(page.getByRole('textbox', { name: 'Title *', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Unfinished draft' })).toHaveCount(0);
    await page.goto(`/coloring/${bookId}`);

    let generatedPages: ColoringPageRecord[] = [];
    await expect
      .poll(
        async () => {
          generatedPages = await pb!.collection('coloring_pages').getFullList<ColoringPageRecord>({
            filter: pb!.filter('book = {:bookId}', { bookId }),
            sort: 'page_number',
          });
          return generatedPages.map(record => record.page_number);
        },
        { timeout: 15_000 }
      )
      .toEqual([1, 2]);

    await page.getByRole('link', { name: /^Open page 1\./ }).click();
    await expect(page).toHaveURL(
      new RegExp(
        `/coloring/${bookId}/pages/${generatedPages[0].id}\\?returnTo=%2Fdashboard%3Fcraft%3Dcoloring$`
      )
    );
    await expect(page.getByRole('heading', { name: 'Page 1', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'add start date', exact: true }).click();
    const startedInput = page.locator('#coloring-page-started-at');
    await startedInput.fill('2026-04-03');
    const saveStarted = startedField(page).getByRole('button', { name: 'Save' });
    await saveStarted.click();
    await expect(saveStarted).toBeDisabled({ timeout: 15_000 });
    await expect
      .poll(
        async () =>
          (await pb!.collection('coloring_pages').getOne<ColoringPageRecord>(generatedPages[0].id))
            .started_at
      )
      .toContain('2026-04-03');
  });

  test('creates a book and edits its saved cover without picking another file', async ({
    page,
  }) => {
    if (!pb) throw new Error('PocketBase E2E client was not initialized.');
    const books = pb.collection('coloring_books');
    const portrait = await openAsBlob('e2e/fixtures/portrait-cover.jpg', { type: 'image/jpeg' });
    const book = await books.create({
      user: userId,
      title: 'Pocket garden',
      total_pages: 1,
      status: 'in_stash',
      cover_image: new File([portrait], 'portrait.jpg', { type: 'image/jpeg' }),
    });

    try {
      await page.goto(`/coloring/${book.id}`);
      await page.getByRole('button', { name: 'Change cover' }).click();
      const editor = page.getByRole('dialog', { name: 'Edit coloring book' });
      await editor.getByLabel('Title *').fill('Square garden');
      const crop = editor.getByRole('button', { name: 'Crop cover image' });
      const dialog = page.getByRole('dialog', { name: 'Crop your cover' });
      await crop.click();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(editor.getByLabel('Title *')).toHaveValue('Square garden');
      await crop.click();
      await dialog.getByRole('button', { name: /Square/ }).click();
      await dialog.getByRole('button', { name: 'Use crop' }).click();
      await expect(dialog).toBeHidden();
      expect((await books.getOne(book.id)).cover_image).toBe(book.cover_image);
      await editor.getByRole('button', { name: 'Save changes' }).click();
      await expect(editor).toBeHidden();

      await page.reload();
      const cover = page.getByRole('img', { name: 'Cover of Square garden' });
      await expect(cover).toHaveJSProperty('naturalWidth', 1200);
      await expect(cover).toHaveJSProperty('naturalHeight', 1200);
    } finally {
      await books.delete(book.id);
    }
  });

  test('creates a book and edits only its active page from book detail', async ({
    page,
    browserName,
  }) => {
    if (!pb) throw new Error('PocketBase E2E client was not initialized.');
    const client = pb;
    const book = await client.collection('coloring_books').create<ColoringBookRecord>({
      user: userId,
      title: `Browser QA active page ${randomUUID()}`,
      total_pages: 2,
      status: 'in_stash',
    });

    try {
      const [first, active] = await client
        .collection('coloring_pages')
        .getFullList<ColoringPageRecord>({
          filter: client.filter('book = {:bookId}', { bookId: book.id }),
          sort: 'page_number',
        });
      await client.collection('coloring_pages').update(active.id, { status: 'in_progress' });

      await page.goto(`/coloring/${book.id}`);
      const changer = page.getByRole('button', { name: /^Change status for page 2:/i });
      const bookInLibrary = page.getByRole('button', { name: 'Book status: In library' });
      const menu = page.getByRole('dialog', { name: 'Change status for page 2' });
      const notStarted = menu.getByRole('button', { name: 'Not started', exact: true });
      const completed = menu.getByRole('button', { name: 'Completed', exact: true });
      await expect(changer).toHaveText('In progress');
      await expect(bookInLibrary).toHaveText('In library');
      await expect(
        page.getByRole('link', { name: 'Open page 1. Status: Not started' })
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'View page 2. Status: In progress' })
      ).toBeVisible();
      await changer.press('Enter');
      await expect(notStarted).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(changer).toBeFocused();

      const readRecords = () =>
        Promise.all([
          client.collection('coloring_books').getOne<ColoringBookRecord>(book.id),
          client.collection('coloring_pages').getOne<ColoringPageRecord>(first.id),
          client.collection('coloring_pages').getOne<ColoringPageRecord>(active.id),
        ]);
      const readStatuses = async () => (await readRecords()).map(record => record.status);
      const completeWithKeyboard = async () => {
        await changer.press('Enter');
        await expect(notStarted).toBeFocused();
        const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
        for (let option = 1; option < 5; option += 1) await page.keyboard.press(tab);
        await expect(completed).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(changer).toHaveText('Completed');
      };
      const [, , initialPage] = await readRecords();
      await completeWithKeyboard();
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(changer).toHaveText('In progress');
      await expect.poll(readStatuses).toStrictEqual(['in_stash', 'not_started', 'in_progress']);
      await expect
        .poll(async () => (await readRecords())[2].completed_at)
        .toBe(initialPage.completed_at);

      await completeWithKeyboard();
      await expect(changer).toBeFocused();
      await expect.poll(readStatuses).toStrictEqual(['in_stash', 'not_started', 'completed']);
      await expect(bookInLibrary).toHaveText('In library');
      expect((await readRecords())[2].completed_at).toBe('');
      const completedPage = await client
        .collection('coloring_pages')
        .update<ColoringPageRecord>(active.id, {
          completed_at: '2025-01-15',
        });
      await client.collection('coloring_pages').update(active.id, { status: 'in_progress' });
      await page.reload();
      await expect(changer).toHaveText('In progress');
      await completeWithKeyboard();
      await expect.poll(readStatuses).toStrictEqual(['in_stash', 'not_started', 'completed']);

      const changeFromCompleted = async () => {
        await changer.click();
        await menu.getByRole('button', { name: 'On hold', exact: true }).click();
        const confirmation = page.getByRole('alertdialog', { name: 'Change from Completed?' });
        await expect(confirmation.getByRole('button', { name: 'Keep completed' })).toBeFocused();
        return confirmation;
      };
      const cancelConfirmation = await changeFromCompleted();
      await page.keyboard.press('Escape');
      await expect(cancelConfirmation).toBeHidden();
      await expect(changer).toBeFocused();
      await expect.poll(readStatuses).toStrictEqual(['in_stash', 'not_started', 'completed']);

      const acceptConfirmation = await changeFromCompleted();
      await acceptConfirmation.getByRole('button', { name: 'Change status' }).click();
      await expect(acceptConfirmation).toBeHidden();
      await expect(changer).toBeFocused();
      await expect(changer).toHaveText('On hold');
      await expect(bookInLibrary).toHaveText('In library');
      await expect.poll(readStatuses).toStrictEqual(['in_stash', 'not_started', 'on_hold']);
      await expect
        .poll(async () => (await readRecords())[2].completed_at)
        .toBe(completedPage.completed_at);
    } finally {
      await client.collection('coloring_books').delete(book.id);
    }
  });
});
