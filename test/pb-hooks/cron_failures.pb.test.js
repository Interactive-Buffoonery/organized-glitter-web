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
  it('reports one Apple revocation failure and keeps logging', () => {
    const { crons, send, warn } = loadCrons('apple_grants.pb.js', {
      'apple_revocation.js': { processPending: failing },
    });

    crons.apple_grant_revocation();

    expect(sentPayloads(send)).toEqual([
      expect.objectContaining({
        event: 'server_cron_failed',
        properties: expect.objectContaining({
          job: 'apple_grant_revocation',
          error_class: 'TypeError',
        }),
      }),
    ]);
    expect(send.mock.calls[0][0].body).not.toContain('user@example.test');
    expect(warn).toHaveBeenCalledOnce();
  });

  it.each([
    ['completed_account_deletion_retention', 'maintainRetention'],
    ['account_deletion_reminder', 'remindPending'],
  ])('reports %s and rethrows the original failure', (job, method) => {
    const { crons, send } = loadCrons('account_deletion.pb.js', {
      'account_deletion.js': { [method]: failing },
    });

    expect(() => crons[job]()).toThrow(TypeError);
    expect(sentPayloads(send)).toStrictEqual([
      expect.objectContaining({
        event: 'server_cron_failed',
        properties: expect.objectContaining({ job, error_class: 'TypeError' }),
      }),
    ]);
    expect(send.mock.calls[0][0].body).not.toContain('user@example.test');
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
      'account_deletion.js': { maintainRetention: vi.fn(), remindPending: vi.fn() },
    });

    crons.completed_account_deletion_retention();
    crons.account_deletion_reminder();

    expect(send).not.toHaveBeenCalled();
  });
});
