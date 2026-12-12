import { isCurrentSessionIdentity, type SessionIdentity } from '@/services/auth/sessionIdentity';
import { SessionChangedError } from '@/services/auth/sessionRecovery';
import { queuedPbRequest } from '@/utils/error/rateLimit';

export function assertImportSession(identity: SessionIdentity): void {
  if (!identity.accountId || !isCurrentSessionIdentity(identity)) throw new SessionChangedError();
}

export async function importSessionRequest<T>(
  identity: SessionIdentity,
  request: () => Promise<T>
): Promise<T> {
  assertImportSession(identity);
  try {
    return await request();
  } finally {
    assertImportSession(identity);
  }
}

export function queuedImportSessionRequest<T>(
  identity: SessionIdentity,
  request: () => Promise<T>
): Promise<T> {
  return queuedPbRequest(() => importSessionRequest(identity, request));
}
