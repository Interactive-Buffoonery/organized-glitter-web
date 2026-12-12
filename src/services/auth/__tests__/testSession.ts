import { pb } from '@/lib/pocketbase';

export function signInForTest(accountId: string) {
  const payload = btoa(JSON.stringify({ id: accountId, exp: 4102444800 }));
  pb.authStore.save(`header.${payload}.signature`, { id: accountId });
}

export function clearTestSession() {
  pb.authStore.clear();
}
