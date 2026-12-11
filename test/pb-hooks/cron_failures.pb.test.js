import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { describe, expect, it, vi } from 'vitest';

import { loadReporter, sentPayloads } from './posthogReporter.js';

function loadCrons(file, workers, { reporterLoads = true } = {}) {
  const { reporter, send } = loadReporter();
  const crons = {};
  const warn = vi.fn();
  vm.runInNewContext(readFileSync(`pb_hooks/${file}`, 'utf8'), {
    __hooks: '/hooks',
    $app: { logger: () => ({ warn }) },
    $apis: { bodyLimit: vi.fn() },
    cronAdd: (name, _schedule, handler) => (crons[name] = handler),
    routerAdd: vi.fn(),
    onRecordAuthWithOAuth2Request: vi.fn(),
    onRecordDelete: vi.fn(),
    onRecordDeleteRequest: vi.fn(),
    require: path => {
      if (path === '/hooks/posthog_reporter.js') {
        if (reporterLoads) return reporter;
        throw new SyntaxError('reporter failed to load');
      }
      if (path === '/hooks/record_request_observer.js') return {};
      const name = path.replace('/hooks/', '');
      if (workers[name]) return workers[name];
      throw new Error(`Unexpected require: ${path}`);
    },
  });
  return { crons, send, warn };
}

const failing = () => {
  throw new TypeError('worker crashed for user@example.test');
};

describe('cron failure reporting', () => {
  it.each([
    [
      'account_deletion.pb.js',
      'account_deletion_posthog',
      { 'account_deletion_posthog.js': { processPending: failing } },
    ],
    [
      'apple_grants.pb.js',
      'apple_grant_revocation',
      { 'apple_revocation.js': { processPending: failing } },
    ],
  ])('%s %s reports one server_cron_failed and keeps logging', (file, job, workers) => {
    const { crons, send, warn } = loadCrons(file, workers);

    crons[job]();

    expect(sentPayloads(send)).toEqual([
      expect.objectContaining({
        event: 'server_cron_failed',
        properties: expect.objectContaining({ job, error_class: 'TypeError' }),
      }),
    ]);
    expect(send.mock.calls[0][0].body).not.toContain('user@example.test');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('reports the retention cron failure and still surfaces it to PocketBase', () => {
    const { crons, send } = loadCrons('account_deletion.pb.js', {
      'account_deletion.js': { maintainRetention: failing },
    });

    expect(() => crons.completed_account_deletion_retention()).toThrow(TypeError);
    expect(sentPayloads(send)).toEqual([
      expect.objectContaining({
        event: 'server_cron_failed',
        properties: expect.objectContaining({
          job: 'completed_account_deletion_retention',
          error_class: 'TypeError',
        }),
      }),
    ]);
  });

  it('keeps the original cron error when the reporter fails to load', () => {
    const { crons } = loadCrons(
      'account_deletion.pb.js',
      { 'account_deletion.js': { maintainRetention: failing } },
      { reporterLoads: false }
    );

    expect(() => crons.completed_account_deletion_retention()).toThrow(TypeError);
  });

  it('stays quiet when cron jobs succeed', () => {
    const { crons, send } = loadCrons('account_deletion.pb.js', {
      'account_deletion.js': { maintainRetention: vi.fn() },
      'account_deletion_posthog.js': { processPending: vi.fn() },
    });

    crons.completed_account_deletion_retention();
    crons.account_deletion_posthog();

    expect(send).not.toHaveBeenCalled();
  });
});
