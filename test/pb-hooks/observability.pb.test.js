import { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

import { describe, expect, it, vi } from 'vitest';

import { loadReporter, sentPayloads } from './posthogReporter.js';

// Hook crashes, validation, rule denials and hook rejections are covered
// against the real binary in scripts/test-server-failure-reporting-pocketbase.mjs.
const HOOKS = [
  'onRecordCreateRequest',
  'onRecordUpdateRequest',
  'onRecordDeleteRequest',
  'onRecordsListRequest',
  'onRecordViewRequest',
];

function loadHooks({ send, reporterLoads = true } = {}) {
  const { reporter, send: sender } = loadReporter({ send });
  const registered = {};
  const context = {
    __hooks: '/hooks',
    require: path => {
      if (path !== '/hooks/posthog_reporter.js') throw new Error(`Unexpected require: ${path}`);
      if (!reporterLoads) throw new SyntaxError('reporter failed to load');
      return reporter;
    },
  };
  for (const name of HOOKS) context[name] = handler => (registered[name] = handler);
  vm.runInNewContext(readFileSync('pb_hooks/record_request_observer.js', 'utf8'), context);
  return { registered, hook: registered.onRecordCreateRequest, send: sender };
}

function recordEvent({
  next = vi.fn(),
  status = 200,
  pattern = 'POST /api/collections/{collection}/records',
} = {}) {
  return {
    app: {},
    next,
    status: () => status,
    collection: { name: 'projects' },
    requestEvent: { request: { pattern } },
  };
}

const throwing = error => () => {
  throw error;
};

// PocketBase 0.43 hands request hooks a GoError whose `value` is the ApiError.
const apiError = status => ({ value: { status, data: {}, rawData: () => null } });

function run(hook, event) {
  try {
    hook(event);
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('record request failure hooks', () => {
  it('binds before every other record request hook', () => {
    const binding = /\bon(Record(Create|Update|Delete|View)Request|RecordsListRequest)\(/;
    const observer = 'require(`${__hooks}/record_request_observer.js`);';
    const late = readdirSync('pb_hooks')
      .filter(file => file.endsWith('.pb.js'))
      .filter(file => {
        const source = readFileSync(`pb_hooks/${file}`, 'utf8');
        const first = source.search(binding);
        const required = source.indexOf(observer);
        return first !== -1 && (required === -1 || required > first);
      });
    expect(late).toEqual([]);
  });

  it('registers on every record request hook', () => {
    expect(Object.keys(loadHooks().registered)).toEqual(HOOKS);
  });

  it('still runs the request when the reporter fails to load', () => {
    const { hook } = loadHooks({ reporterLoads: false });
    const next = vi.fn();

    hook(recordEvent({ next }));

    expect(next).toHaveBeenCalledOnce();
  });

  it('reports thrown and written 5xx responses outside batches only', () => {
    const { hook, send } = loadHooks();

    run(hook, recordEvent({ next: throwing(apiError(500)) }));
    run(hook, recordEvent({ status: 502 }));
    run(hook, recordEvent({ status: 200 }));
    run(hook, recordEvent({ next: throwing(apiError(403)) }));
    run(hook, recordEvent({ status: 500, pattern: '' }));

    expect(sentPayloads(send).map(payload => payload.properties)).toEqual([
      expect.objectContaining({ status: 500, collection: 'projects', error_class: 'Error' }),
      expect.objectContaining({ status: 502, route: 'POST /api/collections/{collection}/records' }),
    ]);
  });

  it('skips Go errors PocketBase answers with 404', () => {
    const { hook, send } = loadHooks();
    const goError = message => ({ value: {}, toString: () => `GoError: ${message}` });

    run(hook, recordEvent({ next: throwing(goError('sql: no rows in result set')) }));
    run(hook, recordEvent({ next: throwing(goError('open x: no such file or directory')) }));
    run(hook, recordEvent({ next: throwing(goError('database is locked')) }));

    expect(sentPayloads(send).map(payload => payload.properties)).toEqual([
      expect.objectContaining({ status: 400, error_class: 'GoError' }),
    ]);
  });

  it('re-throws the original error when reporting fails', () => {
    const { hook } = loadHooks({ send: throwing(new Error('timeout')) });
    const original = apiError(500);

    expect(run(hook, recordEvent({ next: throwing(original) }))).toBe(original);
  });
});
