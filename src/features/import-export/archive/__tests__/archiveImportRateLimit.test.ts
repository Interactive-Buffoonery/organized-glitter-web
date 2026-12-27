import { setImmediate as nextTurn } from 'node:timers/promises';
import JSZip from 'jszip';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { clearArchiveImportRecoveryForAccount } from '@/features/import-export/archive/archiveImportRecovery';
import { importOrganizedGlitterArchive } from '@/features/import-export/archive/importArchive';
import type { OrganizedGlitterArchiveManifestV1 } from '@/features/import-export/archive/types';
import { pb } from '@/lib/pocketbase';

// Network boundary: the real SDK client, without the IndexedDB check that jsdom cannot run.
vi.mock('@/lib/pocketbase', async () => {
  const { default: PocketBase } = await import('pocketbase');
  const client = new PocketBase('http://pb.test').autoCancellation(false);
  return {
    pb: client,
    getFileUrl: () => '',
    resolveFileUrl: (collection: string, id: string, filename: string) =>
      `http://pb.test/api/files/${collection}/${id}/${filename}`,
  };
});

const USER = 'user00000000001';
const DATE = '2025-03-04';
const PHOTO = 'saved photo bytes';

let saved: Record<string, string>[];
let tagLinks: Record<string, string>[];
let attempts: Record<string, number>;
let refusals: Record<string, number>;
let takenId: string | undefined;

const list = (...items: object[]) => ({
  page: 1,
  perPage: 1000,
  totalItems: items.length,
  totalPages: 1,
  items,
});
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function fieldsOf(body: unknown): Record<string, string> {
  if (!(body instanceof FormData)) return JSON.parse(String(body));
  const payload = body.get('@jsonPayload');
  return payload ? JSON.parse(String(payload)) : Object.fromEntries(body as never);
}

function requestName(url: URL, method: string): string {
  if (url.pathname.startsWith('/api/files/token')) return 'token';
  if (url.pathname.startsWith('/api/files/')) return 'photo load';
  const collection = url.pathname.split('/')[3];
  if (url.searchParams.get('fields') === 'project') return 'project lookup';
  return `${method} ${collection}`;
}

async function respond(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  const name = requestName(url, init?.method ?? 'GET');
  attempts[name] = (attempts[name] ?? 0) + 1;
  if (refusals[name]) {
    refusals[name]--;
    return json({ status: 429, message: 'Too many requests.', data: {} }, 429);
  }
  switch (name) {
    case 'token':
      return json({ token: 'file-token' });
    case 'photo load':
      return new Response(PHOTO);
    case 'project lookup':
      return json(list({ project: 'otherkit0000001' }));
    case 'GET projects':
      if (!url.pathname.endsWith('/records')) return json({ id: 'any', user: USER });
      return json(
        list(
          ...[1, 2].map(n => ({
            id: `kit00000000000${n}`,
            user: USER,
            title: `Kit ${n}`,
            status: 'progress',
          }))
        )
      );
    case 'POST restore-diamond-project': {
      const { id, status } = fieldsOf(init?.body);
      return json({ id, status });
    }
    case 'GET tags':
    case 'GET coloring_tags':
      return json(url.pathname.endsWith('/records') ? list() : { id: 'any', user: USER });
    case 'POST tags':
    case 'POST coloring_tags':
      return json({ ...fieldsOf(init?.body), id: 'tag000000000001' });
    case 'POST project_tags':
    case 'POST coloring_book_tags':
      tagLinks.push(fieldsOf(init?.body));
      return json({});
    case 'GET coloring_books':
      return json(
        url.pathname.endsWith('/records')
          ? list({ id: 'book00000000001', user: USER, title: 'Book' })
          : { id: 'book00000000001', user: USER }
      );
    case 'GET coloring_pages':
      return json(
        list({
          id: 'page00000000001',
          book: 'book00000000001',
          page_number: 1,
          status: 'not_started',
        })
      );
    case 'GET progress_notes':
      return json(
        url.searchParams.get('filter')?.includes('kit000000000001')
          ? list({
              id: 'saved0000000001',
              project: 'kit000000000001',
              content: 'Has photo',
              date: `${DATE} 12:00:00.000Z`,
              image: 'saved.jpg',
            })
          : list()
      );
    case 'POST progress_notes':
    case 'POST coloring_page_progress_notes': {
      const note = fieldsOf(init?.body);
      if (note.content === 'Taken ID' && (takenId ??= note.id) === note.id) {
        return json({ status: 400, data: { id: { code: 'validation_not_unique' } } }, 400);
      }
      saved.push(note);
      return json(note);
    }
    default:
      return json(list());
  }
}

beforeEach(() => {
  saved = [];
  tagLinks = [];
  attempts = {};
  refusals = {};
  takenId = undefined;
  clearArchiveImportRecoveryForAccount(USER);
  const claims = btoa(JSON.stringify({ exp: 4102444800, id: USER }));
  pb.authStore.save(`e30.${claims}.x`, { id: USER, collectionId: 'u', collectionName: 'users' });
  vi.stubGlobal('fetch', respond);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  pb.authStore.clear();
});

async function backup(): Promise<File> {
  const note = (ref: string, content: string) => ({ ref, oldId: ref, content, date: DATE });
  const kit = (n: number, contents: string[], tags: string[] = []) => ({
    ref: `project:${n}`,
    oldId: `old-kit-${n}`,
    title: `Kit ${n}`,
    status: 'progress',
    tags,
    progressNotes: contents.map((content, i) => ({
      ...note(`project-note:${n}-${i}`, content),
      ...(content === 'Has photo' && { imagePath: 'photos/one.jpg' }),
    })),
  });
  const manifest = {
    schemaVersion: 2,
    exportedAt: '2026-05-20T00:00:00.000Z',
    source: 'organized-glitter',
    files: [],
    diamondProjects: [
      kit(1, ['Has photo', 'Taken ID', 'Kit one']),
      kit(2, ['Kit two']),
      kit(3, ['Kit three'], ['Gift']),
    ],
    coloringMediums: [],
    coloringBooks: [
      {
        ref: 'coloring-book:1',
        oldId: 'old-book',
        title: 'Book',
        isMystery: false,
        status: 'in_stash',
        totalPages: 1,
        tags: ['Cozy'],
        pages: [
          {
            ref: 'coloring-page:1',
            oldId: 'old-page',
            pageNumber: 1,
            status: 'not_started',
            mediumRefs: [],
            photoPaths: [],
            progressNotes: [
              note('coloring-page-note:1', 'Page one'),
              note('coloring-page-note:2', 'Page two'),
            ],
          },
        ],
      },
    ],
    warnings: [],
  } as unknown as OrganizedGlitterArchiveManifestV1;
  const zip = new JSZip();
  zip.file('photos/one.jpg', PHOTO);
  zip.file('manifest.json', JSON.stringify(manifest));
  return new File([await zip.generateAsync({ type: 'blob' })], 'backup.zip');
}

/** Lets real async work finish while the clock runs ahead. */
async function runUntil(done: () => boolean): Promise<void> {
  while (!done()) {
    await vi.advanceTimersByTimeAsync(50);
    await nextTurn();
  }
}

async function restore(session?: Parameters<typeof importOrganizedGlitterArchive>[1]) {
  const work = importOrganizedGlitterArchive(await backup(), session);
  let settled = false;
  work.then(
    () => (settled = true),
    () => (settled = true)
  );
  await runUntil(() => settled);
  return work;
}

it.each([
  'POST progress_notes',
  'POST coloring_page_progress_notes',
  'GET progress_notes',
  'GET coloring_page_progress_notes',
  'project lookup',
  'photo load',
  'POST tags',
  'POST project_tags',
  'POST coloring_tags',
  'POST coloring_book_tags',
])('saves every note once when %s is refused by the rate limit', async name => {
  refusals = { [name]: 2 };

  const result = await restore();

  expect(refusals[name]).toBe(0);
  expect(result.errors).toStrictEqual([]);
  expect(saved.map(note => note.content)).toStrictEqual([
    'Taken ID',
    'Kit one',
    'Kit two',
    'Kit three',
    'Page one',
    'Page two',
  ]);
  expect(tagLinks).toHaveLength(2);
});

it('reports a lasting refusal without waiting again for every later kit', async () => {
  refusals = { 'POST progress_notes': Infinity };
  const startedAt = Date.now();

  const result = await restore();

  // Ten attempts for the first kit, then one for each of the other two.
  expect(attempts['POST progress_notes']).toBe(12);
  expect(Date.now() - startedAt).toBeLessThan(30_000);
  expect(result.errors).toHaveLength(3);
  expect(saved.map(note => note.content)).toStrictEqual(['Page one', 'Page two']);
});

it.each([
  { change: 'cancelled', message: 'Archive import was cancelled' },
  { change: 'account', message: 'The signed-in account changed during archive import' },
])('stops during a rate limit wait: $change', async ({ change, message }) => {
  refusals = { 'POST progress_notes': 1 };
  const cancel = new AbortController();
  let currentUserId = USER;
  const outcome = restore({
    userId: USER,
    getCurrentUserId: () => currentUserId,
    signal: cancel.signal,
  }).then(
    () => ({ error: undefined, at: Date.now() }),
    (error: Error) => ({ error, at: Date.now() })
  );
  while (!attempts['POST progress_notes']) await nextTurn();

  const changedAt = Date.now();
  if (change === 'cancelled') cancel.abort();
  else currentUserId = 'user00000000002';

  const { error, at } = await outcome;
  expect(error?.message).toContain(message);
  expect(at - changedAt).toBeLessThan(1000);
  expect(attempts['POST progress_notes']).toBe(1);
  expect(saved).toStrictEqual([]);
});
