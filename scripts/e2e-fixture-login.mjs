import PocketBase from 'pocketbase';
import { testBackend } from './e2e-targets.mjs';

export async function loginForFixture() {
  const pocketBaseUrl = testBackend(process.env.VITE_POCKETBASE_URL ?? '');
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;

  if (!email || !password) {
    console.error(
      'Missing E2E_TEST_EMAIL or E2E_TEST_PASSWORD. Load the matching test account first.'
    );
    process.exit(1);
  }

  const pb = new PocketBase(pocketBaseUrl);
  await pb.collection('users').authWithPassword(email, password);
  const userId = pb.authStore.record?.id;
  if (!userId) {
    console.error('PocketBase did not return an authenticated E2E user.');
    process.exit(1);
  }
  return { pb, userId };
}
