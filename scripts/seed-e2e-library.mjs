// Read-only dashboard journeys look up these records by title.
import PocketBase from 'pocketbase';
import { devBackend, testBackend } from './e2e-targets.mjs';

const backend = testBackend(process.env.VITE_POCKETBASE_URL ?? '');
if (backend !== devBackend) throw new Error('Use the local bootstrap for loopback databases');
const pb = new PocketBase(backend);
const { record } = await pb
  .collection('users')
  .authWithPassword(process.env.E2E_TEST_EMAIL, process.env.E2E_TEST_PASSWORD);
if (record.username !== 'e2eweb') throw new Error('Expected the dedicated web E2E account');
const user = record.id;

async function ensure(collection, fields, values) {
  const records = pb.collection(collection);
  const filter = pb.filter(fields.map(key => `${key} = {:${key}}`).join(' && '), values);
  const existing = await records.getList(1, 1, { filter });
  return existing.items[0] ?? records.create(values);
}

const settings = await ensure('user_dashboard_settings', ['user'], {
  user,
  vertical_enabled: { diamond_painting: true, coloring_books: true },
});
if (!settings.vertical_enabled?.coloring_books || !settings.vertical_enabled?.diamond_painting) {
  const updated = await pb.collection('user_dashboard_settings').update(settings.id, {
    vertical_enabled: { diamond_painting: true, coloring_books: true },
  });
  if (!updated.vertical_enabled?.coloring_books) throw new Error('Coloring tracker is disabled');
}
await ensure('projects', ['user', 'title'], {
  user,
  title: 'Local Active Kit',
  status: 'progress',
  kit_category: 'full',
  drill_shape: 'square',
});
const book = await ensure('coloring_books', ['user', 'title'], {
  user,
  title: 'Local Garden Coloring Book',
  is_mystery: true,
  status: 'in_progress',
  total_pages: 40,
});
const pages = pb.collection('coloring_pages');
const page = await pages.getFirstListItem(
  pb.filter('book = {:book} && page_number = 1', { book: book.id })
);
const today = new Date().toISOString().slice(0, 10);
if (!page.revealed_subject) {
  await pages.update(page.id, {
    status: 'in_progress',
    revealed_subject: 'Local flower page',
    revealed_at: today,
    started_at: today,
  });
}
await ensure('coloring_page_progress_notes', ['user', 'page'], {
  user,
  page: page.id,
  date: today,
  content: 'Synthetic E2E coloring note.',
});
