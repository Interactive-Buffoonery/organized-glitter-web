import { pb } from '@/lib/pocketbase';

export function signInForTest(
  accountId: string,
  fields: { coloring_walkthrough_seen?: boolean; verified?: boolean } = {}
) {
  const payload = btoa(JSON.stringify({ id: accountId, exp: 4102444800 }));
  pb.authStore.save(`header.${payload}.signature`, { id: accountId, ...fields });
}

export function clearTestSession() {
  pb.authStore.clear();
}
