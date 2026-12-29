import { expect, test } from '@playwright/test';
import type PocketBase from 'pocketbase';

import { randomUUID } from 'node:crypto';

import { createClient, deleteRecord } from '../fixtures/local-client';
import { assertLocalE2ETargets } from '../fixtures/local-safety';

type ProjectRecord = {
  id: string;
  image?: string;
  title: string;
  user: string;
  company?: string;
  artist?: string;
  source_url?: string;
  general_notes?: string;
  date_purchased?: string;
  date_received?: string;
  date_started?: string;
  date_completed?: string;
  width?: number;
  height?: number;
  total_diamonds?: number;
  color_count?: number;
};

type RelatedRecord = {
  id: string;
  name: string;
  user: string;
};

const pocketBaseUrl = process.env.VITE_POCKETBASE_URL ?? 'http://localhost:8090';
const appUrl = process.env.E2E_APP_URL ?? 'http://localhost:3000';

const deleteIfPresent = async (pb: PocketBase, collection: string, recordId: string | null) => {
  if (!recordId) return;

  await deleteRecord(pb, collection, recordId);
};

test.describe('Full project edit field clearing', () => {
  let pb: PocketBase;
  let projectId: string | null = null;
  let companyId: string | null = null;
  let artistId: string | null = null;

  test.beforeAll(async () => {
    assertLocalE2ETargets({
      appUrl,
      pocketBaseUrl,
      specName: 'Full project edit field clearing',
    });
    pb = await createClient(pocketBaseUrl, 'project clearing E2E test');
  });

  // Other specs rely on the shared fixture project keeping its fields intact.
  test.beforeEach(async () => {
    const userId = pb.authStore.record!.id;
    const suffix = randomUUID().slice(0, 8);
    const company = await pb.collection('companies').create<RelatedRecord>({
      user: userId,
      name: `E2E Clear Company ${suffix}`,
    });
    companyId = company.id;

    const artist = await pb.collection('artists').create<RelatedRecord>({
      user: userId,
      name: `E2E Clear Artist ${suffix}`,
    });
    artistId = artist.id;

    const project = await pb.collection('projects').create<ProjectRecord>({
      user: userId,
      title: `E2E Project Clear ${suffix}`,
      status: 'progress',
      kit_category: 'full',
      drill_shape: 'round',
      company: company.id,
      artist: artist.id,
      source_url: 'https://example.com/original-project',
      general_notes: 'Original project note',
      date_purchased: '2026-01-02',
      date_received: '2026-01-03',
      date_started: '2026-01-04',
      date_completed: '2026-01-05',
      width: 30.5,
      height: 40.5,
      total_diamonds: 12000,
      color_count: 48,
    });
    projectId = project.id;
  });

  test.afterEach(async () => {
    await deleteIfPresent(pb, 'projects', projectId);
    await deleteIfPresent(pb, 'companies', companyId);
    await deleteIfPresent(pb, 'artists', artistId);
    projectId = null;
    companyId = null;
    artistId = null;
  });

  test('saves notes while a pending kit detail request is still loading', async ({ page }) => {
    const id = projectId!;
    const projectData = {
      id,
      userId: pb.authStore.record!.id,
      title: 'Pending kit',
      status: 'progress',
      tagNames: [],
    };
    await page.addInitScript(project => {
      const usr = { fromNavigation: true, projectId: project.id, projectData: project };
      history.replaceState({ usr, idx: 0 }, '');
    }, projectData);

    // Hold only the first detail read so the real save and its refetch can proceed.
    const detail = `**/api/collections/projects/records/${id}*`;
    const { promise, resolve } = Promise.withResolvers<void>();
    await page.route(
      detail,
      async route => {
        await promise;
        await route.continue();
      },
      { times: 1 }
    );
    try {
      const loading = page.waitForRequest(detail);
      await page.goto(`/projects/${id}`);
      await loading;
      await page.getByRole('button', { name: 'Add note', exact: true }).click();
      await page.getByLabel('Project notes').fill('Sorted the drills');
      await page
        .getByRole('complementary')
        .getByRole('button', { name: 'Save', exact: true })
        .click();
      await expect
        .poll(async () => (await pb.collection('projects').getOne<ProjectRecord>(id)).general_notes)
        .toBe('Sorted the drills');
    } finally {
      resolve();
    }
  });

  test('persists every optional full-form clear instruction', async ({ page }) => {
    expect(projectId).toBeTruthy();
    await page.goto(`/projects/${projectId}/edit`);

    await expect(page.getByLabel('Title *')).toBeVisible({ timeout: 15_000 });

    await page.getByRole('combobox', { name: 'Company' }).click();
    await page.getByRole('option', { name: 'No company' }).click();
    await page.getByRole('combobox', { name: 'Artist' }).click();
    await page.getByRole('option', { name: 'No artist' }).click();

    for (const dateLabel of ['date purchased', 'date received', 'date started', 'date completed']) {
      await page.getByRole('button', { name: `Clear ${dateLabel}` }).click();
    }

    for (const inputId of ['totalDiamonds', 'colorCount', 'width', 'height']) {
      await page.locator(`#${inputId}`).fill('');
    }

    await page.getByLabel('Source URL').fill('');
    await page.getByLabel('Project notes').fill('');
    await page.getByRole('button', { name: 'Save changes' }).click();

    await expect
      .poll(() => pb.collection('projects').getOne<ProjectRecord>(projectId!), { timeout: 15_000 })
      .toMatchObject({
        company: '',
        artist: '',
        source_url: '',
        general_notes: '',
        date_purchased: '',
        date_received: '',
        date_started: '',
        date_completed: '',
        width: 0,
        height: 0,
        total_diamonds: 0,
        color_count: 0,
      });
  });
});
