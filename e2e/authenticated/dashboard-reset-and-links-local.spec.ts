import { expect, test, type Page } from '@playwright/test';
import PocketBase from 'pocketbase';

import { assertLocalE2ETargets } from '../fixtures/local-safety';

const appUrl = process.env.E2E_APP_URL ?? 'http://localhost:3000';
const pocketBaseUrl = process.env.VITE_POCKETBASE_URL ?? 'http://localhost:8090';

test.use({ serviceWorkers: 'block' });

test('clears diamond filters from the empty state while keeping the search and sort', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(
    '/dashboard?search=No+matching+project&sort=kit_name&dir=asc&searchAllFields=true&includeArchived=true'
  );

  const emptyState = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'No matching projects' }),
  });
  const clear = emptyState.getByRole('button', { name: 'Clear filters' });
  await clear.click();
  await expect(clear).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Search projects' })).toHaveValue(
    'No matching project'
  );
  await expect(page).toHaveURL(/[?&]sort=kit_name/);
  await expect(page).toHaveURL(/[?&]dir=asc/);
  await expect(page).toHaveURL(/[?&]searchAllFields=true/);
  await expect(page).not.toHaveURL(/[?&]includeArchived=/);
  await expect(
    page.getByText('No projects match “No matching project” in titles, notes and kit links.')
  ).toBeVisible();
});

for (const craft of ['diamond', 'coloring'] as const) {
  test(`clears ${craft} filters and keeps search and sort on phone and desktop`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (checkingInteractions && message.type() === 'error') errors.push(message.text());
    });
    let checkingInteractions = false;

    for (const width of [390, 1280]) {
      checkingInteractions = false;
      await page.setViewportSize({ width, height: 900 });
      const coloring = craft === 'coloring';
      const mobile = width === 390;
      const search = coloring
        ? page.getByRole('searchbox', { name: 'Search coloring books' })
        : page.getByRole('textbox', { name: 'Search projects' });
      const term = coloring ? 'Local Garden' : 'Local Active Kit';
      const filterName = coloring ? 'Archived books' : 'Archived kits';
      const sortField = coloring ? 'title' : 'kit_name';
      await page.goto(`/dashboard?${coloring ? 'craft=coloring&' : ''}sort=${sortField}&dir=asc`);
      await expect(search).toBeVisible();
      checkingInteractions = true;
      if (!coloring && mobile) {
        await search.fill('L');
        await page.setViewportSize({ width: 1280, height: 900 });
        await expect(search).toHaveValue('L');
        await page.setViewportSize({ width, height: 900 });
      }
      await search.fill(term);
      await expect(page).toHaveURL(new RegExp(`[?&]${coloring ? 'q' : 'search'}=`));
      await expect(page.getByRole('button', { name: /^Clear filters$/i })).toHaveCount(0);

      if (!coloring) {
        await search.fill('Fake local progress project');
        await expect(page.getByRole('heading', { name: 'No matching projects' })).toBeVisible();
        await page.getByRole('combobox', { name: 'Search in: Titles only' }).click();
        await page.getByRole('option', { name: 'Titles, notes and kit links' }).click();
        await expect(page).toHaveURL(/[?&]searchAllFields=true/);
        await expect(search).toHaveValue('Fake local progress project');
        await expect(page.getByRole('heading', { name: term, exact: true })).toBeVisible();
      }
      if (mobile) {
        await page.getByRole('button', { name: /^Open filters(?:\. 0 filters active)?$/i }).click();
      }
      const controls = mobile ? page.getByRole('dialog') : page;
      const checkbox = controls.getByRole('checkbox', { name: filterName });
      const reset = controls.getByRole('button', {
        name: mobile ? 'Reset' : 'Reset all filters',
        exact: true,
      });
      if (mobile) await expect(reset).toBeDisabled();
      else await expect(reset).toBeHidden();
      await checkbox.check();
      await expect(page).toHaveURL(/[?&]includeArchived=true/);
      await reset.click();
      await expect(checkbox).not.toBeChecked();
      await expect(page).not.toHaveURL(/[?&]includeArchived=/);

      if (mobile) {
        await expect(reset).toBeDisabled();
        await controls.getByRole('button', { name: 'Close filters', exact: true }).last().click();
      } else {
        await expect(reset).toBeHidden();
      }
      if (!coloring) {
        await page.getByRole('combobox', { name: 'Search in: Titles + more' }).click();
        await page.getByRole('option', { name: 'Titles only' }).click();
        await expect(page).not.toHaveURL(/[?&]searchAllFields=/);
        await expect(page.getByRole('heading', { name: 'No matching projects' })).toBeVisible();
        await search.fill(term);
      }
      await expect(search).toHaveValue(term);
      await expect(page).toHaveURL(new RegExp(`[?&]sort=${sortField}`));
      await expect(page).toHaveURL(/[?&]dir=asc/);
      await expect(
        page.getByText(coloring ? 'Local Garden Coloring Book' : term, { exact: true }).first()
      ).toBeVisible();
      await expect(page.getByRole('button', { name: /^Clear filters$/i })).toHaveCount(0);
      expect(errors).toEqual([]);

      const screenshotDir = process.env.E2E_LIBRARY_SCREENSHOTS;
      if (screenshotDir) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: `${screenshotDir}/clear-filters-${craft}-${width}.png`,
          animations: 'disabled',
        });
      }
    }
  });
}

for (const path of ['/dashboard', '/projects/new']) {
  test(`explains a disabled coloring tracker at ${path}`, async ({ page }) => {
    if (path === '/projects/new') await page.setViewportSize({ width: 390, height: 844 });
    const settingsList = /\/api\/collections\/user_dashboard_settings\/records\?/;
    await page.route(settingsList, async route => {
      const response = await route.fetch();
      const data = await response.json();
      for (const item of data.items ?? []) {
        item.vertical_enabled = { diamond_painting: true, coloring_books: false };
      }
      await route.fulfill({ response, json: data });
    });

    const [settings] = await Promise.all([
      page.waitForResponse(
        response => response.request().method() === 'GET' && settingsList.test(response.url())
      ),
      page.goto(`${path}?craft=coloring`),
    ]);
    expect(settings.ok()).toBe(true);
    const notice = page.getByRole('status').filter({ hasText: 'The coloring tracker is off.' });
    await expect(notice).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${path}\\?craft=coloring$`));
    if (path === '/dashboard') {
      const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
      await expect(navigation.getByRole('link', { name: 'Library' })).toHaveAttribute(
        'aria-current',
        'page'
      );
    }
    await notice.getByRole('link', { name: 'Open tracker settings' }).click();
    const toggle = page.getByRole('switch', { name: 'Coloring books' });
    await expect(toggle).toBeEnabled();
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toBeInViewport();
  });
}

test('focuses the coloring switch after tracker settings load in a new tab', async ({
  context,
}) => {
  const page = await context.newPage();
  const trackerSettings = Promise.withResolvers<void>();
  await page.route('**/api/collections/user_dashboard_settings/records?*', async route => {
    const response = await route.fetch();
    const data = await response.json();
    for (const item of data.items ?? []) {
      item.vertical_enabled = { diamond_painting: true, coloring_books: false };
    }
    await trackerSettings.promise;
    await route.fulfill({ response, json: data });
  });

  try {
    await page.goto('/profile#vertical-coloring');
    const toggle = page.getByRole('switch', { name: 'Coloring books' });
    await expect(toggle).toBeDisabled();
    trackerSettings.resolve();
    await expect(toggle).toBeEnabled();
    await expect(toggle).toBeFocused();
    await expect(toggle).toBeInViewport();
  } finally {
    trackerSettings.resolve();
  }
});

test('keeps table metadata visible with a 240-character kit title', async ({ page }) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Dashboard long title' });
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) throw new Error('Missing E2E credentials for dashboard long title.');

  const pb = new PocketBase(pocketBaseUrl);
  const { record: user } = await pb.collection('users').authWithPassword(email, password);
  const title = 'A'.repeat(240);
  const project = await pb.collection('projects').create({
    user: user.id,
    title,
    company: 'localcompany001',
    status: 'stash',
    kit_category: 'full',
    drill_shape: 'square',
    width: 30,
    height: 40,
  });

  try {
    await page.addInitScript(() => localStorage.setItem('dashboard-view-type', 'table'));
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/dashboard?sort=kit_name&dir=asc');
      const projectButton = page.getByRole('button', { name: `Open project ${title}` });
      await expect(projectButton).toBeVisible();
      await projectButton.scrollIntoViewIfNeeded();
      await expect(projectButton.getByText(title, { exact: true })).toHaveAttribute('title', title);
      if (width === 1280) {
        const table = page.getByRole('table');
        const row = table.getByRole('row').filter({ has: projectButton });
        await expect(row.getByText('Local Sparkle Studio')).toBeInViewport();
        await expect(row.getByText('In stash')).toBeInViewport();
        await expect(row.getByRole('cell', { name: '30 × 40 cm', exact: true })).toBeInViewport();
        await expect(row.getByRole('cell', { name: 'Square', exact: true })).toBeInViewport();
        expect(
          await table.evaluate(element => {
            const container = element.parentElement!;
            return container.scrollWidth <= container.clientWidth;
          })
        ).toBe(true);
      } else {
        await expect(projectButton.getByText('Local Sparkle Studio')).toBeInViewport();
        await expect(projectButton.getByText('In stash')).toBeInViewport();
        await expect(projectButton.getByText('30 × 40 cm')).toBeInViewport();
        await expect(projectButton.getByText('Square')).toBeInViewport();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width
        );
      }
      const screenshotDir = process.env.E2E_LIBRARY_SCREENSHOTS;
      if (screenshotDir) {
        await page.screenshot({
          path: `${screenshotDir}/long-kit-title-${width}.png`,
          animations: 'disabled',
        });
      }
    }
  } finally {
    await pb.collection('projects').delete(project.id);
  }
});

test('opens Library at the top and restores history across reload', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.goto('/stats');
  const monthlyChart = page.getByRole('group', { name: 'Completions by month' });
  await expect(monthlyChart).toBeVisible();
  const scrollY = () => page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollTo({ top: 480, behavior: 'instant' }));
  await expect.poll(scrollY).toBeGreaterThan(400);
  const departureY = await scrollY();
  await page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name: 'Library' })
    .click();
  await expect(page.getByRole('textbox', { name: 'Search projects' })).toBeVisible();
  await expect.poll(scrollY).toBe(0);
  await page.evaluate(() => window.scrollTo({ top: 180, behavior: 'instant' }));
  await expect.poll(scrollY).toBeGreaterThan(100);
  const libraryY = await scrollY();
  const settings = Promise.withResolvers<void>();
  const settingsRequest = page.waitForRequest(
    '**/api/collections/user_dashboard_settings/records?*'
  );
  await page.route('**/api/collections/user_dashboard_settings/records?*', async route => {
    await settings.promise;
    await route.continue();
  });
  try {
    await page.reload();
    await settingsRequest;
  } finally {
    settings.resolve();
  }
  await expect(page.getByRole('textbox', { name: 'Search projects' })).toBeVisible();
  await expect.poll(async () => Math.abs((await scrollY()) - libraryY)).toBeLessThanOrEqual(2);
  const stats = Promise.withResolvers<void>();
  const chartRequest = page.waitForRequest('**/api/stats/completions?*');
  await page.route('**/api/stats/completions?*', async route => {
    await stats.promise;
    await route.continue();
  });
  try {
    await page.goBack();
    await chartRequest;
  } finally {
    stats.resolve();
  }
  await expect(monthlyChart).toBeVisible();
  // The sticky header changes its border when the page scrolls.
  await expect.poll(async () => Math.abs((await scrollY()) - departureY)).toBeLessThanOrEqual(2);
  await page.goForward();
  await expect.poll(async () => Math.abs((await scrollY()) - libraryY)).toBeLessThanOrEqual(2);
});

test('kit Back restores the Overview or Library entry and handles direct links', async ({
  page,
}) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Kit return history' });

  await test.step('returns to the scrolled Overview entry', async () => {
    const screenshots = process.env.E2E_LIBRARY_SCREENSHOTS;
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 568 });
      await page.goto('/overview');
      const crafts = page.getByRole('group', { name: 'Filter active projects' });
      const craft = crafts.getByRole('button', { name: 'Diamond paintings' });
      const featured = page.locator('[id^="overview-item-"]').first();
      await crafts.getByRole('button', { name: 'Coloring pages' }).click();
      await expect(featured).toHaveAttribute('id', /^overview-item-coloring-page-/);
      await craft.click();
      await expect(featured).toHaveAttribute('id', /^overview-item-diamond-project-/);
      const sort = page.getByRole('button', { name: /^Sort activity by/ });
      await sort.click();
      await page.getByRole('radio', { name: /Name A to Z/ }).click();
      await expect(page.getByRole('radiogroup', { name: 'Sort activity' })).toBeHidden();

      const kit = page.getByRole('link', { name: /^Local Active Kit\b/ });
      const showAll = page.getByRole('button', { name: /^Show all \(/ });
      if (await showAll.isVisible()) await showAll.click();
      await kit.focus();
      await kit.evaluate(element =>
        element.scrollIntoView({ block: 'start', behavior: 'instant' })
      );
      const scrollY = () => page.evaluate(() => window.scrollY);
      const previousY = await scrollY();
      if (width === 320) expect(previousY).toBeGreaterThan(0);

      await kit.press('Enter');
      await expect(page).toHaveURL(/\/projects\/localproject003$/);
      const back = page.getByRole('button', { name: /^Back to (Home|Library)$/ });
      await expect(back).toBeVisible();
      if (screenshots) await page.screenshot({ path: `${screenshots}/kit-detail-${width}.png` });
      await back.press('Enter');
      await expect(page).toHaveURL(/\/overview$/);
      await expect(craft).toHaveAttribute('aria-pressed', 'true');
      await expect(sort).toHaveAccessibleName('Sort activity by Name A to Z');
      await expect(kit).toBeFocused();
      await expect(kit).toBeInViewport();
      await expect.poll(async () => Math.abs((await scrollY()) - previousY)).toBeLessThanOrEqual(2);
      if (screenshots)
        await page.screenshot({ path: `${screenshots}/overview-return-${width}.png` });

      await page.goForward();
      await expect(back).toHaveAccessibleName('Back to Home');
      await page.goBack();
      await expect(kit).toBeFocused();
      await expect.poll(async () => Math.abs((await scrollY()) - previousY)).toBeLessThanOrEqual(2);
    }
  });

  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) throw new Error('Missing local E2E credentials.');

  const pb = new PocketBase(pocketBaseUrl);
  const { record: user } = await pb.collection('users').authWithPassword(email, password);
  const fixtureIds: string[] = [];

  try {
    for (const title of ['History kit A', 'History kit B', 'History kit C', 'History kit D']) {
      const project = await pb.collection('projects').create({
        user: user.id,
        title,
        status: 'completed',
        company: 'localcompany001',
        kit_category: 'full',
        drill_shape: 'square',
        date_completed: '2024-12-12',
      });
      fixtureIds.push(project.id);
    }

    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => localStorage.setItem('dashboard-view-type', 'grid'));
    const library = '/dashboard?status=completed&sort=kit_name&dir=asc';
    await page.goto(library);
    await page.getByRole('button', { name: /^Sort & view/ }).click();
    await page.getByRole('button', { name: '1 across', exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    const card = page.getByRole('button', { name: /Open project History kit D/ });
    await card.evaluate(element =>
      element.scrollIntoView({ block: 'center', behavior: 'instant' })
    );
    const scrollY = () => page.evaluate(() => window.scrollY);
    const previousY = await scrollY();
    expect(previousY).toBeGreaterThan(200);
    const detail = `/projects/${fixtureIds.at(-1)}`;
    const back = page.getByRole('button', { name: 'Back to Library' });

    await card.focus();
    await card.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    await back.click();
    await expect(page).toHaveURL(new RegExp(`${library.replace('?', '\\?')}$`));
    await expect(card).toBeInViewport();
    await expect(card).toBeFocused();
    const screenshots = process.env.E2E_LIBRARY_SCREENSHOTS;
    if (screenshots) await page.screenshot({ path: `${screenshots}/library-back-320.png` });
    await expect.poll(async () => Math.abs((await scrollY()) - previousY)).toBeLessThanOrEqual(2);

    await page.goForward();
    await expect(back).toBeVisible();
    await page.goBack();
    await expect(card).toBeInViewport();
    await expect.poll(async () => Math.abs((await scrollY()) - previousY)).toBeLessThanOrEqual(2);

    await page.goto(detail);
    await back.click();
    await expect(page.getByTestId('library-page-heading')).toBeVisible();
    await expect.poll(scrollY).toBe(0);
  } finally {
    for (const id of fixtureIds) await pb.collection('projects').delete(id);
  }
});

test('returns from nested coloring pages to the original Library entry', async ({
  page,
  browserName,
}) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem('coloring-dashboard-view-type', 'grid'));
  const library = '/dashboard?craft=coloring&sort=title&dir=asc&includeArchived=true';
  const title = 'Local Garden Coloring Book';
  const book = page.getByRole('link', { name: new RegExp(title) }).first();
  const navigation = page.getByRole('navigation', { name: 'Coloring page' });
  const back = page.getByRole('link', { name: 'Coloring books', exact: true });
  const scrollY = () => page.evaluate(() => window.scrollY);
  const backToBook = navigation.getByRole('link', { name: `Back to ${title}`, exact: true });
  const bookByline = page
    .locator('header')
    .filter({
      has: page.getByRole('heading', { name: 'Page 2', exact: true }),
    })
    .getByRole('link', { name: title, exact: true });
  const cases = [{ width: 320, target: backToBook }];
  if (browserName === 'chromium') {
    cases.push({ width: 1280, target: bookByline }, { width: 1280, target: backToBook });
  }

  let pageUrl = '';
  let libraryY = 0;
  for (const { width, target } of cases) {
    await page.setViewportSize({ width, height: 480 });
    await page.goto(library);
    await book.evaluate(element => {
      element.scrollIntoView({ block: 'center', behavior: 'instant' });
      element.focus({ preventScroll: true });
    });
    libraryY = await scrollY();
    expect(libraryY).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    await page.getByRole('link', { name: /^Open page 1\./ }).click();
    await page.getByRole('link', { name: 'Next coloring page, page 2' }).click();
    await expect(page.getByRole('heading', { name: 'Page 2', exact: true })).toBeVisible();
    pageUrl = page.url();
    await target.click();
    await back.click();
    await expect(page).toHaveURL(url => url.pathname + url.search === library);
    await expect(book).toBeFocused();
    await expect.poll(async () => Math.abs((await scrollY()) - libraryY)).toBeLessThanOrEqual(2);
  }

  await page.goForward();
  await expect(back).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(url => url.pathname + url.search === library);
  await expect(book).toBeFocused();

  await page.goForward();
  await expect(back).toBeVisible();
  await page.reload();
  await back.click();
  await expect(page).toHaveURL(url => url.pathname + url.search === library);
  await expect.poll(async () => Math.abs((await scrollY()) - libraryY)).toBeLessThanOrEqual(2);

  // A copied page URL carries the filters but has no Library entry to restore.
  await page.goto(pageUrl);
  await backToBook.click();
  await back.click();
  await expect(page).toHaveURL(url => url.pathname + url.search === library);
  await expect.poll(scrollY).toBe(0);

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/overview');
  await page.getByRole('link', { name: /Local Garden Coloring Book\s*Page 1, Coloring/ }).click();
  await expect(page.getByRole('heading', { name: 'Local flower page' })).toBeVisible();
  await backToBook.click();
  await page.getByRole('main').getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test('keeps a pending company edit open and allows retry after failure', async ({ page }) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Company edit dismissal' });
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) throw new Error('Missing local E2E credentials.');
  const pb = new PocketBase(pocketBaseUrl);
  const { record: user } = await pb.collection('users').authWithPassword(email, password);
  const company = await pb
    .collection('companies')
    .create({ user: user.id, name: 'Pending edit company' });
  const updatePath = `**/api/collections/companies/records/${company.id}`;
  let attempts = 0;
  let saveStarted!: () => void;
  let releaseSave!: () => void;
  const started = new Promise<void>(resolve => {
    saveStarted = resolve;
  });
  const pending = new Promise<void>(resolve => {
    releaseSave = resolve;
  });

  try {
    await page.route(updatePath, async route => {
      if (route.request().method() !== 'PATCH') return route.continue();
      attempts += 1;
      if (attempts > 1) return route.continue();
      saveStarted();
      await pending;
      await route.fulfill({
        status: 400,
        json: { code: 400, message: 'Save rejected', data: {} },
      });
    });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/options/companies');
    await page.getByRole('button', { name: `Actions for ${company.name}` }).click();
    await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Edit company' });
    const name = editor.getByRole('textbox', { name: /Company name/ });
    const save = editor.getByRole('button', { name: 'Update company' });
    const draft = 'Company after retry';
    await name.fill(draft);
    await save.click();
    await started;

    await page.keyboard.press('Escape');
    await expect(editor).toBeVisible();
    await page.mouse.click(10, 10);
    await expect(editor).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Close', exact: true })).toBeHidden();
    await expect(save).toBeDisabled();
    expect(attempts).toBe(1);

    releaseSave();
    await expect(name).toHaveValue(draft);
    await expect(save).toBeEnabled();
    await save.click();
    await expect(editor).toBeHidden();
    await expect(page.getByRole('row').filter({ hasText: draft })).toBeVisible();
    expect(attempts).toBe(2);
  } finally {
    releaseSave();
    await page.unrouteAll({ behavior: 'wait' });
    await pb.collection('companies').delete(company.id);
  }
});

for (const { item, path, collection } of [
  { item: 'company', path: 'companies', collection: 'companies' },
  { item: 'artist', path: 'artists', collection: 'artists' },
  { item: 'publisher', path: 'publishers', collection: 'book_publishers' },
  { item: 'illustrator', path: 'illustrators', collection: 'book_illustrators' },
]) {
  test(`shows a new ${item} added before its list finishes loading`, async ({ page }) => {
    assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Add before list loads' });
    const email = process.env.E2E_TEST_EMAIL;
    const password = process.env.E2E_TEST_PASSWORD;
    if (!email || !password) throw new Error('Missing local E2E credentials.');
    const pb = new PocketBase(pocketBaseUrl);
    await pb.collection('users').authWithPassword(email, password);
    const name = `Early ${item}`;
    let releaseFirstList!: () => void;
    const firstListReleased = new Promise<void>(resolve => {
      releaseFirstList = resolve;
    });
    let heldFirstList = false;

    try {
      await page.route(
        url => url.pathname === `/api/collections/${collection}/records`,
        async route => {
          if (heldFirstList || route.request().method() !== 'GET') return route.continue();
          heldFirstList = true;
          const response = await route.fetch();
          await firstListReleased;
          await route.fulfill({ response });
        }
      );
      await page.goto(`/options/${path}`);
      await page.getByRole('button', { name: `Add ${item}`, exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox').first().fill(name);
      await page.keyboard.press('Enter');
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('row').filter({ hasText: name })).toBeVisible();
      expect(heldFirstList).toBe(true);
    } finally {
      releaseFirstList();
      await page.unrouteAll({ behavior: 'wait' });
      const added = await pb.collection(collection).getFullList({ filter: `name = "${name}"` });
      for (const { id } of added) await pb.collection(collection).delete(id);
    }
  });
}

const managedLists = [
  {
    path: 'tags',
    collection: 'tags',
    edit: 'Edit tag',
    fields: { color: '#417596', slug: 'compact-row-tag' },
  },
  {
    path: 'tags',
    collection: 'coloring_tags',
    edit: 'Edit tag',
    fields: { color: '#6A548A', slug: 'compact-row-coloring-tag' },
  },
  { path: 'artists', collection: 'artists', edit: 'Edit artist', fields: {} },
  {
    path: 'coloring-mediums',
    collection: 'coloring_mediums',
    edit: 'Edit coloring medium',
    fields: { type: 'colored_pencil', brand: 'Studio Collection', color_count: 72 },
  },
  {
    path: 'illustrators',
    collection: 'book_illustrators',
    edit: 'Edit book illustrator',
    fields: {},
  },
];

for (const entry of managedLists) {
  test(`opens the compact row actions for ${entry.collection} and restores focus`, async ({
    page,
  }, testInfo) => {
    assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Compact row actions' });
    const email = process.env.E2E_TEST_EMAIL;
    const password = process.env.E2E_TEST_PASSWORD;
    if (!email || !password) throw new Error('Missing local E2E credentials.');
    const pb = new PocketBase(pocketBaseUrl);
    const { record: user } = await pb.collection('users').authWithPassword(email, password);
    const collection = pb.collection(entry.collection);
    const name = 'AReallyLongNameForCheckingPhoneRows';
    const updatedName = 'RenamedLongNameForCheckingPhoneRows';
    const record = await collection.create({ user: user.id, name, ...entry.fields });
    let deleted = false;

    try {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(`/options/${entry.path}`);
      const row = page.getByRole('row').filter({ hasText: name });
      await expect(row).toBeVisible();
      const screenshots = process.env.E2E_LIBRARY_SCREENSHOTS;
      if (screenshots) {
        for (const width of [320, 390, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          for (const colorScheme of ['light', 'dark'] as const) {
            await page.emulateMedia({ colorScheme });
            await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
            await page.screenshot({
              path: `${screenshots}/${testInfo.project.name}-${entry.collection}-${width}-${colorScheme}.png`,
              animations: 'disabled',
              scale: 'css',
            });
          }
        }
        await page.setViewportSize({ width: 320, height: 700 });
      }

      const rowTrigger = (recordName: string) =>
        page.getByRole('button', { name: `Actions for ${recordName}`, exact: true });
      const trigger = rowTrigger(name);
      await expect(trigger).toBeVisible();
      await expect(row.getByRole('button')).toHaveCount(1);
      const box = await trigger.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect((box?.x ?? 320) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
      expect(
        await page.getByRole('table').evaluate(element => {
          const container = element.parentElement!;
          return container.scrollWidth <= container.clientWidth;
        })
      ).toBe(true);
      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('menuitem', { name: 'Edit', exact: true })).toBeFocused();
      await page.keyboard.press('Enter');
      const editor = page.getByRole('dialog', { name: entry.edit, exact: true });
      await expect(editor.getByRole('textbox').first()).toHaveValue(name);
      await page.keyboard.press('Escape');
      await expect(editor).toBeHidden();
      await expect(trigger).toBeFocused();

      await trigger.click();
      await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
      await editor.getByRole('textbox').first().fill(updatedName);
      await editor.getByRole('button', { name: /^(Update tag|Update artist|Save)$/ }).click();
      await expect(editor).toBeHidden();
      const updatedTrigger = rowTrigger(updatedName);
      await expect(updatedTrigger).toBeFocused();

      await updatedTrigger.click();
      await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
      const confirm = page.getByRole('alertdialog');
      await expect(confirm.getByText(new RegExp(updatedName))).toBeVisible();
      await confirm.getByRole('button', { name: 'Cancel' }).click();
      await expect(updatedTrigger).toBeFocused();

      await updatedTrigger.click();
      await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
      await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(confirm).toBeHidden();
      await expect(page.getByText(updatedName, { exact: true })).toBeHidden();
      deleted = true;
    } finally {
      if (!deleted) await collection.delete(record.id);
    }
  });
}

test('keeps Add in place while the progress picker loads', async ({ page }) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/overview');
    const add = page.getByRole('button', { name: 'Add new item', includeHidden: true });
    await expect(page.getByRole('link', { name: /Local Garden Coloring Book/ })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const before = await add.boundingBox();
    await add.click();
    const note = page.getByRole('menuitem', { name: 'Add a progress note' });
    const download = Promise.withResolvers<void>();
    await page.route('**/*', async route => {
      if (route.request().resourceType() === 'script') await download.promise;
      await route.continue();
    });
    try {
      await note.click();
      await expect(page.getByRole('status').filter({ hasText: 'Loading…' })).toBeVisible();
      expect.soft(await add.boundingBox(), `Add at ${width}px`).toStrictEqual(before);
    } finally {
      download.resolve();
      await page.unrouteAll({ behavior: 'wait' });
    }
    await expect(
      page.getByRole('dialog', { name: 'In-progress pages and projects' })
    ).toBeVisible();
  }
});

function progressFocusState(page: Page) {
  return page.getByRole('dialog', { includeHidden: true }).evaluateAll(dialogs => {
    const focus = document.activeElement;
    const addButtons = Array.from(document.getElementsByTagName('button')).filter(
      button => button.ariaLabel === 'Add new item'
    );
    const dialogKind = (dialog: Element) => {
      const title = document.getElementById(
        dialog.getAttribute('aria-labelledby') ?? ''
      )?.textContent;
      if (title?.startsWith('Add progress note to')) return 'editor';
      if (title === 'In-progress pages and projects') return 'picker';
      return 'other';
    };
    return {
      focus: focus?.getAttribute('role') ?? focus?.localName,
      dialogs: dialogs.map(dialog => ({
        kind: dialogKind(dialog),
        state: dialog.getAttribute('data-state'),
        containsFocus: dialog.contains(focus),
        ariaHidden: !!dialog.closest('[aria-hidden="true"]'),
      })),
      addButtons: addButtons.map(button => ({
        focused: button === focus,
        visible: button.checkVisibility({ visibilityProperty: true }),
        ariaHidden: !!button.closest('[aria-hidden="true"]'),
        inert: !!button.closest('[inert]'),
      })),
    };
  });
}

test('opens the progress picker from desktop Overview and identifies the book before the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/overview');
  const bookPage = /Local Garden Coloring Book\s*Page 1, Coloring/;
  await expect(page.getByRole('link', { name: bookPage })).toBeVisible();
  const add = page.getByRole('button', { name: 'Add new item' });
  const target = page.getByRole('dialog').getByRole('button', { name: bookPage });
  for (const step of ['picker', 'editor']) {
    await add.press('Enter');
    await page.getByRole('menuitem', { name: 'Add a progress note' }).press('Enter');
    await expect(target).toBeVisible();
    if (step === 'editor') {
      await target.click();
      await expect(page.getByRole('dialog', { name: /Add progress note to/ })).toBeVisible();
    }
    const previousErrors = test.info().errors.length;
    await page.keyboard.press('Escape');
    const afterEscape = await progressFocusState(page);
    await expect.soft(add, `Focus after closing the ${step}`).toBeFocused();
    if (test.info().errors.length > previousErrors) {
      const atFailure = await progressFocusState(page);
      console.warn(`Focus after closing the ${step}`, JSON.stringify({ afterEscape, atFailure }));
    }
  }
});

test('keeps a progress note draft when Overview switches to bottom navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/overview');
  await page.getByRole('button', { name: 'Add new item' }).click();
  await page.getByRole('menuitem', { name: 'Add a progress note' }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('button', { name: /Local Garden Coloring Book\s*Page 1, Coloring/ })
    .click();
  const caption = dialog.getByRole('textbox', { name: 'Progress note content' });
  await caption.fill('Finished the garden path');
  const screenshots = process.env.E2E_LIBRARY_SCREENSHOTS;
  if (screenshots)
    await page.screenshot({ path: `${screenshots}/draft-1280.png`, animations: 'disabled' });

  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.locator('body')).toHaveClass(/has-bottom-nav/);
  await expect(caption).toHaveText('Finished the garden path');
  if (screenshots)
    await page.screenshot({ path: `${screenshots}/draft-320.png`, animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Add new item' })).toBeFocused();
});

test('keeps the single project open while reviewing filters', async ({ page }) => {
  await page.goto('/randomizer?diamondStatus=progress,stash');
  await page.getByRole('button', { name: /Spin the wheel/ }).press('Enter');
  await expect(page.getByRole('button', { name: /Spin again from/ })).toBeFocused({
    timeout: 12000,
  });
  const choices = page.getByRole('region', { name: 'Choose items' });
  await expect(choices.getByRole('button', { name: /Deselect Local Active Kit/ })).toBeVisible();
  await choices.getByRole('button', { name: 'Deselect all', exact: true }).click();
  await choices.getByRole('button', { name: /^Select Local Active Kit/ }).click();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Kits', exact: true })).toBeVisible();
  await expect(choices.getByRole('button', { name: /Deselect Local Active Kit/ })).toBeVisible();
  const preview = page.getByRole('button', { name: 'Preview project', exact: true });
  await preview.click();
  const dialog = page.getByRole('dialog', { name: 'Project preview' });
  await expect(dialog.getByRole('link', { name: 'Open full project' })).toHaveAttribute(
    'href',
    '/projects/' + (process.env.E2E_FIXTURE_PROJECT_ID ?? 'localproject003')
  );
  await page.keyboard.press('Escape');
  await expect(preview).toBeFocused();
  await expect(page.getByRole('link', { name: 'Local Active Kit', exact: true })).toHaveAttribute(
    'href',
    '/projects/' + (process.env.E2E_FIXTURE_PROJECT_ID ?? 'localproject003')
  );
  await expect(page.getByRole('button', { name: /Spin the wheel/ })).toHaveCount(0);
});

test('keeps phone overlays below the status bar', async ({ page }) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Phone overlays' });
  await page.setViewportSize({ width: 390, height: 844 });
  const inset = 62;
  const setInset = () =>
    page.evaluate(
      top => document.documentElement.style.setProperty('--safe-top', top + 'px'),
      inset
    );
  await page.goto(`/projects/${process.env.E2E_FIXTURE_PROJECT_ID ?? 'localproject003'}`);
  await setInset();
  await page.getByRole('button', { name: 'Edit project' }).click();
  const dialog = page.getByRole('dialog');
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  await cancel.click({ trial: true });
  expect.soft((await dialog.boundingBox())!.y, 'Edit drawer').toBeGreaterThanOrEqual(inset);
  await cancel.click();

  await page.goto('/overview');
  await setInset();
  await page.getByRole('button', { name: 'Add new item' }).click();
  await page.getByRole('menuitem', { name: 'Add a progress note' }).click();
  await dialog
    .getByRole('button', { name: /Local Garden Coloring Book\s*Page 1, Coloring/ })
    .click();
  await dialog.getByRole('textbox', { name: 'Progress note content' }).fill('Finished the petals');
  const close = dialog.getByRole('button', { name: 'Close', exact: true });
  await expect(close).toBeVisible();
  expect.soft((await close.boundingBox())!.y, 'Note close button').toBeGreaterThanOrEqual(inset);
  await dialog.getByRole('button', { name: 'Add note', exact: true }).click();
  const toast = page.locator('[data-sonner-toast][data-type="success"]').first();
  await expect(toast).toBeVisible();
  await expect
    .poll(async () => (await toast.boundingBox())?.y, { timeout: 2000 })
    .toBeGreaterThanOrEqual(inset);
});

test('Library shortcuts keep a kit in place and offer book actions separately', async ({
  page,
}) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Library shortcuts' });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/dashboard?search=Local+Active+Kit');
  await page.getByRole('button', { name: /^Sort & view/ }).click();
  await button('List').click();
  await expect(page.getByRole('group', { name: 'Grid size' })).toBeHidden();
  await button('Done').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  const kit = page.getByRole('link', { name: /Open project Local Active Kit/ });
  await expect(kit).toBeVisible();
  await kit.click({ trial: true });
  const bounds = await kit.boundingBox();
  if (!bounds) throw Error('Missing kit');
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(bounds.x + 225, y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 80, y, { steps: 8 });
  await page.mouse.up();
  await expect(button('Log')).toBeVisible();
  await expect(button('Photo')).toBeVisible();
  const title = await kit.getByRole('heading').boundingBox();
  const log = await button('Log').boundingBox();
  if (!title || !log) throw Error('Missing shortcut or title');
  expect(title.x + title.width).toBeLessThanOrEqual(log.x);
  await button('More').click();
  const menu = page.getByRole('menu');
  await expect(menu.getByText('Log progress', { exact: true })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Change status' }).click();
  await expect(menu.getByText('Local Active Kit', { exact: true })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Back' }).click();
  await menu.getByRole('menuitem', { name: 'Change status' }).click();
  await menu.getByRole('menuitem', { name: 'On hold', exact: true }).click();
  await expect(kit).toHaveAccessibleName(/On hold/);
  await button('Undo').click();
  await expect(kit).toHaveAccessibleName(/In progress/);
  await page.reload();
  await expect(kit).toHaveAccessibleName(/In progress/);
  await page.goto('/dashboard?craft=coloring');
  const book = page.getByRole('link', { name: /Local Garden Coloring Book/ }).first();
  await book.press('Shift+F10');
  await expect(menu.getByText('View pages', { exact: true })).toBeVisible();
  await expect(menu.getByText('Log progress', { exact: true })).toHaveCount(0);
});

test('Library action menus open without navigating away from a desktop row', async ({ page }) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Library action menus' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/dashboard?search=Local+Active+Kit');
  const views = page.getByRole('group', { name: 'Library view' });
  for (const layout of ['Table', 'List', 'Grid']) {
    await views.getByRole('button', { name: layout, exact: true }).click();
    const more = page.getByRole('button', { name: 'More actions for Local Active Kit' });
    await more.click();
    await page.getByRole('menuitem', { name: 'Change status' }).click();
    await expect(page.getByRole('menuitem', { name: /In progress/ })).toBeDisabled();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
  }
});

async function createStatusKit(title: string, status = 'stash') {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Kit status' });
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) throw new Error('Missing local E2E credentials.');
  const pb = new PocketBase(pocketBaseUrl);
  const { record: user } = await pb.collection('users').authWithPassword(email, password);
  const projects = pb.collection('projects');
  const project = await projects.create({
    user: user.id,
    title,
    status,
    kit_category: 'full',
    drill_shape: 'square',
  });
  return { projects, project };
}

test('kit detail preserves a completion saved in another session', async ({ page }) => {
  const { projects, project } = await createStatusKit('Concurrent completion');
  try {
    await page.goto(`/projects/${project.id}`);
    const status = page.getByRole('button', { name: 'Kit status: In stash' });
    await expect(status).toBeVisible();
    await projects.update(project.id, { status: 'completed', date_completed: '2024-12-12' });

    await status.click();
    await page.getByRole('button', { name: 'On hold', exact: true }).click();
    await expect(page.getByText('This project changed elsewhere.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Kit status: Completed' })).toBeVisible();
    expect((await projects.getOne(project.id)).status).toBe('completed');
  } finally {
    await projects.delete(project.id);
  }
});

async function loseStatusReply(page: Page, projectId: string, committed: boolean) {
  let writes = 0;
  await page.route(`**/api/collections/projects/records/${projectId}*`, async route => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    writes += 1;
    if (committed) expect((await route.fetch()).ok()).toBe(true);
    await route.abort('failed');
  });
  return () => writes;
}

test('kit detail confirms a saved status when the reply is lost', async ({ page }) => {
  const { projects, project } = await createStatusKit('Lost status reply', 'purchased');
  try {
    const writes = await loseStatusReply(page, project.id, true);
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: 'Kit status: Purchased' }).click();
    await page.getByRole('button', { name: 'In stash', exact: true }).click();
    await expect(page.getByText('Kit status changed to In stash')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Kit status: In stash' })).toBeVisible();
    expect(writes()).toBe(1);
    expect((await projects.getOne(project.id)).status).toBe('stash');
  } finally {
    await projects.delete(project.id);
  }
});

test('kit detail asks to check a status it cannot confirm', async ({ page }) => {
  const { projects, project } = await createStatusKit('Unconfirmed status', 'purchased');
  try {
    await loseStatusReply(page, project.id, false);
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: 'Kit status: Purchased' }).click();
    await page.getByRole('button', { name: 'In stash', exact: true }).click();
    await expect(page.getByText('Save not confirmed')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Kit status: Purchased' })).toBeVisible();
  } finally {
    await projects.delete(project.id);
  }
});

test('kit detail allows a status change after archiving and reopening', async ({ page }) => {
  const { projects, project } = await createStatusKit('Reopened status kit');
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.addInitScript(() => localStorage.setItem('dashboard-view-type', 'grid'));
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: 'More project actions' }).click();
    await page.getByRole('menuitem', { name: 'Archive project' }).click();
    await page.getByRole('checkbox', { name: 'Archived kits' }).check();
    await page.getByRole('textbox', { name: 'Search projects' }).fill('Reopened status kit');
    await page.getByRole('button', { name: /Open project Reopened status kit/ }).click();
    await page.getByRole('button', { name: 'Kit status: Archived' }).click();
    await page.getByRole('button', { name: 'On hold', exact: true }).click();
    await expect(page.getByText('Kit status changed to On hold')).toBeVisible();
    expect((await projects.getOne(project.id)).status).toBe('onhold');
  } finally {
    await projects.delete(project.id);
  }
});

test('Library asks before reopening a kit with a completion date', async ({ page }) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Library completed kit' });
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) throw new Error('Missing local E2E credentials.');
  const pb = new PocketBase(pocketBaseUrl);
  const { record: user } = await pb.collection('users').authWithPassword(email, password);
  const project = await pb.collection('projects').create({
    user: user.id,
    title: 'Dated finished kit',
    status: 'completed',
    company: 'localcompany001',
    kit_category: 'full',
    drill_shape: 'square',
    date_completed: '2024-12-12',
  });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/dashboard?search=Dated+finished+kit');
    const more = page.getByRole('button', { name: 'More actions for Dated finished kit' });
    await more.click();
    await page.getByRole('menuitem', { name: 'Change status' }).click();
    await page.getByRole('menuitem', { name: 'In progress' }).click();
    await page.getByRole('button', { name: 'Keep completed' }).click({ timeout: 5000 });
    await expect(more).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /^Sort & view/ }).click();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    const row = page.getByRole('link', { name: /Open project Dated finished kit/ });
    await row.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Change status' }).click();
    await page.getByRole('menuitem', { name: 'In progress', exact: true }).click();
    await page.getByRole('button', { name: 'Keep completed' }).click();
    await expect(row).toBeFocused();
    expect((await pb.collection('projects').getOne(project.id)).status).toBe('completed');
  } finally {
    await pb.collection('projects').delete(project.id);
  }
});

test.describe('Library touch menus', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('More opens on click without a preceding pointer event', async ({ page }) => {
    assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Library touch menus' });
    await page.goto('/dashboard?search=Local+Active+Kit');
    await page
      .getByRole('button', { name: 'More actions for Local Active Kit' })
      .evaluate(button => (button as HTMLButtonElement).click());
    await expect(page.getByRole('menuitem', { name: 'Change status' })).toBeVisible();
  });

  test('a tap outside the menu dismisses it without opening the kit underneath', async ({
    page,
  }) => {
    assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Library touch menus' });
    await page.goto('/dashboard?search=Local+Active+Kit');
    const kit = page.getByRole('button', { name: /Open project.*Local Active Kit/ });
    const bounds = await kit.boundingBox();
    if (!bounds) throw Error('Missing kit');
    await page.getByRole('button', { name: 'More actions for Local Active Kit' }).tap();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.touchscreen.tap(bounds.x + 30, bounds.y + 20);
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(kit).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard/);
  });
});

test('verification stops if the session changes during password sign-in', async ({ page }) => {
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Verification session' });
  const admin = new PocketBase(pocketBaseUrl);
  await admin
    .collection('_superusers')
    .authWithPassword(
      process.env.E2E_DELETION_ADMIN_EMAIL!,
      process.env.E2E_DELETION_ADMIN_PASSWORD!
    );
  const email = `verify-${crypto.randomUUID()}@localhost.test`;
  const password = crypto.randomUUID();
  const account = await admin.collection('users').create({
    email,
    password,
    passwordConfirm: password,
    username: 'Verification fixture',
    verified: false,
  });
  try {
    const claims = Buffer.from(JSON.stringify({ email, id: account.id, exp: 4102444800 })).toString(
      'base64url'
    );
    await page.goto('/auth/verify-email/header.' + claims + '.signature');
    await page.route('**/api/collections/users/auth-with-password*', async route => {
      const response = await route.fetch();
      expect(response.status()).toBe(403);
      await page.evaluate(() =>
        (window as Window & { pb: { authStore: { clear(): void } } }).pb.authStore.clear()
      );
      await route.fulfill({ response });
    });
    await page.getByLabel('Password you signed up with').fill(password);
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
    await expect(
      page.getByText('Your session changed. Please try signing in again.')
    ).toBeVisible();
  } finally {
    await admin.collection('users').delete(account.id);
  }
});

test('Library does not offer Undo for a status saved by another tab', async ({ page }) => {
  const title = 'Concurrent kit status';
  const { projects, project } = await createStatusKit(title, 'progress');
  try {
    await page.route(`**/api/collections/projects/records/${project.id}*`, async route => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      await projects.update(project.id, { status: 'onhold' });
      await route.abort('failed');
    });
    await page.goto('/dashboard?search=' + encodeURIComponent(title));
    await page.getByRole('button', { name: 'More actions for ' + title }).click();
    await page.getByRole('menuitem', { name: 'Change status' }).click();
    await page.getByRole('menuitem', { name: 'On hold', exact: true }).click();
    await expect(page.getByText('Status set to On hold')).toBeVisible();
    expect(await page.getByRole('button', { name: 'Undo' }).count()).toBe(0);
  } finally {
    await projects.delete(project.id);
  }
});

test('All time keeps the chart and retries an incomplete coloring total', async ({ page }) => {
  const summary = '**/api/stats/coloring/summary?*';
  await page.route(summary, route => route.abort('failed'));
  await page.goto('/stats');
  await page.getByRole('combobox', { name: 'Completion period' }).selectOption('all');
  await expect(page.getByRole('group', { name: 'Completions by year' })).toBeVisible();
  const totals = page.getByRole('group', { name: 'Completed totals' });
  await expect(page.getByText('Coloring total unavailable')).toBeVisible({ timeout: 15000 });
  await expect(totals).not.toContainText('coloring page');
  await page.unroute(summary);
  await page.getByRole('button', { name: 'Retry', exact: true }).first().click();
  await expect(totals).toContainText('coloring page');
});

test('All time retries the chart and missing coloring total together', async ({ page }) => {
  const summary = '**/api/stats/coloring/summary?*';
  const yearly = '**/api/stats/coloring/completions/yearly*';
  const firstSummary = page.waitForRequest(summary);
  await page.route(summary, route => route.abort('failed'));
  await page.route(yearly, async route => {
    await firstSummary;
    await route.abort('failed');
  });
  await page.goto('/stats');
  await page.getByRole('combobox', { name: 'Completion period' }).selectOption('all');
  await expect(page.getByText('Completion chart did not load')).toBeVisible({ timeout: 15000 });
  await page.unroute(summary);
  await page.unroute(yearly);
  await page.getByRole('button', { name: 'Retry', exact: true }).first().click();
  await expect(page.getByRole('group', { name: 'Completions by year' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Completed totals' })).toContainText(
    'coloring page'
  );
});
