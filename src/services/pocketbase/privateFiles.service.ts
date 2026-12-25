import { pb } from '@/lib/pocketbase';

export const PrivateFilesService = {
  getToken(): Promise<string> {
    return pb.files.getToken({ signal: AbortSignal.timeout(20_000) });
  },

  getCurrentUserId(): string | undefined {
    return pb.authStore.record?.id;
  },

  getBaseUrl(): string {
    return pb.baseUrl;
  },
};
