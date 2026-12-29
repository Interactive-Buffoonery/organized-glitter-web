import PocketBase from 'pocketbase';

export const createClient = async (pocketBaseUrl: string, suite: string) => {
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) {
    throw new Error(`Missing E2E_TEST_EMAIL or E2E_TEST_PASSWORD for ${suite}.`);
  }

  const pb = new PocketBase(pocketBaseUrl);
  await pb.collection('users').authWithPassword(email, password);
  if (!pb.authStore.record?.id) {
    throw new Error('PocketBase did not return an authenticated E2E user.');
  }
  return pb;
};

export const deleteRecord = async (pb: PocketBase, collection: string, id: string) => {
  try {
    await pb.collection(collection).delete(id);
  } catch (error) {
    const status = typeof error === 'object' && error && 'status' in error ? error.status : null;
    if (status !== 404) throw error;
  }
};
