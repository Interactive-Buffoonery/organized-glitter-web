import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { pb } from '@/lib/pocketbase';
import {
  ArchiveRestoreV3Service,
  type RestoreArchiveItemRequest,
} from '@/services/pocketbase/archiveRestoreV3.service';

const request = {
  backupId: 'backup',
  partNumber: 1,
  partCount: 1,
  inventoryDigest: 'digest',
  item: { kind: 'diamond-project', itemId: 'project:1', assets: [] },
} as unknown as RestoreArchiveItemRequest;
const receipt = {
  outcome: 'created',
  itemId: 'project:1',
  targetRecordId: 'record',
  scaffoldedParentCount: 0,
  assetOutcomes: [],
};

const originalUrl = pb.baseURL;
let server: Server;
let statuses: number[];
let receivedAt: number[];

beforeEach(async () => {
  receivedAt = [];
  server = createServer((incoming, response) => {
    incoming.resume();
    receivedAt.push(Date.now());
    const status = statuses[Math.min(receivedAt.length, statuses.length) - 1];
    response.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    });
    response.end(JSON.stringify(status === 200 ? receipt : { status, message: 'Refused' }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  pb.baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(async () => {
  vi.useRealTimers();
  pb.baseURL = originalUrl;
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
});

/** Lets the real local requests finish while the clock runs ahead. */
async function settle<T>(work: Promise<T>) {
  let done = false;
  const outcome = work.then(
    value => ({ value }),
    (error: unknown) => ({ error })
  );
  void outcome.then(() => (done = true));
  while (!done) {
    await vi.advanceTimersByTimeAsync(100);
    await nextTurn();
  }
  return outcome;
}

it('sends a rate-limited item again after two seconds', async () => {
  statuses = [429, 200];

  expect(await settle(ArchiveRestoreV3Service.restoreItem({ request, assets: new Map() }))).toEqual(
    { value: receipt }
  );

  expect(receivedAt).toHaveLength(2);
  expect(receivedAt[1] - receivedAt[0]).toBeGreaterThanOrEqual(2000);
});

it.each([
  { status: 429, attempts: 10 },
  { status: 500, attempts: 1 },
])('reports a lasting $status after $attempts attempts', async ({ status, attempts }) => {
  statuses = [status];

  expect(
    await settle(ArchiveRestoreV3Service.restoreItem({ request, assets: new Map() }))
  ).toMatchObject({ error: { status } });
  expect(receivedAt).toHaveLength(attempts);
});

it('stops at once when the restore is cancelled during the wait', async () => {
  statuses = [429, 200];
  const cancel = new AbortController();
  const work = ArchiveRestoreV3Service.restoreItem({
    request,
    assets: new Map(),
    signal: cancel.signal,
  });
  const cancelled = expect(work).rejects.toMatchObject({ name: 'AbortError' });
  while (receivedAt.length === 0) {
    await vi.advanceTimersByTimeAsync(100);
    await nextTurn();
  }
  // The clock is now stopped, so the next pending timer is the wait before another attempt.
  while (vi.getTimerCount() === 0) await nextTurn();

  cancel.abort();

  await cancelled;
  expect(receivedAt).toHaveLength(1);
});
