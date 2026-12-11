import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { describe, expect, it, vi } from 'vitest';

import { loadReporter, sentPayloads } from './posthogReporter.js';

function loadWorker(order = []) {
  const { reporter, send } = loadReporter({
    send: vi.fn(() => {
      order.push('send');
      return { statusCode: 200 };
    }),
  });
  const module = { exports: {} };
  vm.runInNewContext(readFileSync('pb_hooks/account_deletion_posthog.js', 'utf8'), {
    module,
    __hooks: '/hooks',
    DateTime: class {
      string() {
        return '2026-12-11 00:00:00.000Z';
      }
    },
    DynamicModel: class {},
    arrayOf: () => [],
    require: path => {
      if (path === '/hooks/posthog_reporter.js') return reporter;
      throw new Error(`Unexpected require: ${path}`);
    },
  });
  return { worker: module.exports, send };
}

function appWithUnresolvedJobs(lastErrors, order = []) {
  const warn = vi.fn(() => order.push('log'));
  const app = {
    logger: () => ({ warn }),
    db: () => ({
      newQuery: sql => ({
        bind: () => ({
          all: rows => {
            if (sql.includes('next_alert <=')) rows.push(...lastErrors.map((_, id) => ({ id })));
          },
        }),
      }),
    }),
    findRecordById: (_collection, id) => ({
      getString: field => (field === 'last_error' ? lastErrors[id] : ''),
      set: vi.fn(),
    }),
    save: vi.fn(),
    runInTransaction: callback => {
      callback(app);
      order.push('commit');
    },
  };
  return { app, order };
}

describe('account deletion unresolved alerts', () => {
  it('reports each unresolved reason after the alert commits', () => {
    const order = [];
    const { worker, send } = loadWorker(order);
    const { app } = appWithUnresolvedJobs(['transport', 'transport', 'owner@example.test'], order);

    worker.processPending(app, null);

    expect(order).toEqual(['commit', 'log', 'commit', 'send', 'send']);
    expect(sentPayloads(send).map(payload => [payload.event, payload.properties])).toEqual([
      ['account_deletion_unresolved', expect.objectContaining({ reason: 'transport', count: 2 })],
      [
        'account_deletion_unresolved',
        expect.objectContaining({ reason: 'worker_failure', count: 1 }),
      ],
    ]);
    expect(JSON.stringify(send.mock.calls)).not.toContain('owner@example.test');
  });

  it('reports nothing when every job is resolved', () => {
    const { worker, send } = loadWorker();

    worker.processPending(appWithUnresolvedJobs([]).app, null);

    expect(send).not.toHaveBeenCalled();
  });
});
