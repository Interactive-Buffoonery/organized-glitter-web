import posthog from 'posthog-js';
import type { DeletionIntent } from './types';

export const FENCE_PREFIX = 'og:account-deletion:analytics-fence:v1:';
let suspended = false;

export function isDeletionAnalyticsBlocked(): boolean {
  if (suspended) return true;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      if (localStorage.key(index)?.startsWith(FENCE_PREFIX)) return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function armDeletionTransportFence(backendUrl: string, accountId: string): string {
  const id = crypto.randomUUID();
  localStorage.setItem(
    `${FENCE_PREFIX}${encodeURIComponent(backendUrl)}:${accountId}:${id}`,
    String(Date.now())
  );
  return id;
}

export function inspectUnownedDeletionTransportFence(
  backendUrl: string,
  intents: DeletionIntent[]
): { checking: boolean; orphan: boolean; waitMs: number } {
  const prefix = `${FENCE_PREFIX}${encodeURIComponent(backendUrl)}:`;
  let waitMs = 0;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const suffix = key.slice(prefix.length);
      const separator = suffix.lastIndexOf(':');
      if (separator < 1) return { checking: false, orphan: true, waitMs: 0 };
      const accountId = suffix.slice(0, separator);
      const fenceId = suffix.slice(separator + 1);
      if (
        intents.some(
          intent => intent.accountId === accountId && intent.transportFenceId === fenceId
        )
      )
        continue;
      const createdAt = Number(localStorage.getItem(key));
      const age = Date.now() - createdAt;
      if (!Number.isFinite(age) || age < 0 || age >= 5000)
        return { checking: false, orphan: true, waitMs: 0 };
      waitMs = Math.max(waitMs, 5000 - age);
    }
  } catch {
    return { checking: false, orphan: true, waitMs: 0 };
  }
  return { checking: waitMs > 0, orphan: false, waitMs };
}

export function releaseDeletionTransportFence(
  backendUrl: string,
  accountId: string,
  expectedId?: string
): void {
  const key = `${FENCE_PREFIX}${encodeURIComponent(backendUrl)}:${accountId}`;
  localStorage.removeItem(expectedId ? `${key}:${expectedId}` : key);
}

export function isDeletionAnalyticsSuspended(): boolean {
  return suspended;
}

export function suspendDeletionAnalytics(): void {
  if (suspended) return;
  suspended = true;
  if (!posthog.config?.token) return;
  posthog.opt_out_capturing();
  posthog.stopSessionRecording();
}

export function resumeDeletionAnalytics(): void {
  suspended = false;
}
