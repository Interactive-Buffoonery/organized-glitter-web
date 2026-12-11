import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { describe, expect, it, vi } from 'vitest';

import { loadReporter, sentPayloads } from './posthogReporter.js';

function loadMiddleware(send) {
  const { reporter, send: sender } = loadReporter({ send });
  const middlewares = [];
  vm.runInNewContext(readFileSync('pb_hooks/observability.pb.js', 'utf8'), {
    __hooks: '/hooks',
    routerUse: handler => middlewares.push(handler),
    require: path => {
      if (path === '/hooks/posthog_reporter.js') return reporter;
      throw new Error(`Unexpected require: ${path}`);
    },
  });
  expect(middlewares).toHaveLength(1);
  return { middleware: middlewares[0], send: sender };
}

function requestEvent({ next = vi.fn(), status = 200, collection = 'projects' } = {}) {
  return {
    app: {},
    next,
    status: () => status,
    request: {
      pattern: 'POST /api/collections/{collection}/records',
      pathValue: name => (name === 'collection' ? collection : ''),
    },
  };
}

// PocketBase 0.43 hands middleware a GoError whose `value` is the ApiError.
function apiError(status, { data = {}, cause = null } = {}) {
  return { value: { status, data, message: 'Failed to create record.', rawData: () => cause } };
}

function run(middleware, event) {
  try {
    middleware(event);
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('server request failure middleware', () => {
  it('reports a hook crash once and re-throws the original error', () => {
    const { middleware, send } = loadMiddleware();
    const original = apiError(400, {
      cause: new TypeError("Cannot read property 'value' of undefined (title: Secret kit)"),
    });

    const thrown = run(
      middleware,
      requestEvent({
        next: () => {
          throw original;
        },
      })
    );

    expect(thrown).toBe(original);
    expect(send).toHaveBeenCalledOnce();
    const [payload] = sentPayloads(send);
    expect(payload.event).toBe('server_request_failed');
    expect(payload.distinct_id).toBe('server');
    expect(payload.properties).toEqual({
      route: 'POST /api/collections/{collection}/records',
      collection: 'projects',
      status: 400,
      error_class: 'TypeError',
      environment: 'production',
      $process_person_profile: false,
      $geoip_disable: true,
    });
    expect(send.mock.calls[0][0].body).not.toMatch(/Secret kit|Cannot read/);
  });

  it.each([
    ['field validation', apiError(400, { data: { title: { code: 'validation_required' } } })],
    ['a hook BadRequestError', apiError(400)],
    ['a forbidden request', apiError(403)],
    ['a missing record', apiError(404)],
  ])('ignores %s', (_label, original) => {
    const { middleware, send } = loadMiddleware();

    const thrown = run(
      middleware,
      requestEvent({
        next: () => {
          throw original;
        },
      })
    );

    expect(thrown).toBe(original);
    expect(send).not.toHaveBeenCalled();
  });

  it('reports thrown 5xx errors', () => {
    const { middleware, send } = loadMiddleware();

    run(
      middleware,
      requestEvent({
        next: () => {
          throw apiError(500);
        },
      })
    );

    expect(sentPayloads(send)[0].properties.status).toBe(500);
  });

  it('reports an unwrapped error from a custom route as a 400', () => {
    const { middleware, send } = loadMiddleware();
    const original = new TypeError('boom');

    const thrown = run(
      middleware,
      requestEvent({
        collection: '',
        next: () => {
          throw original;
        },
      })
    );

    expect(thrown).toBe(original);
    const [payload] = sentPayloads(send);
    expect(payload.properties.status).toBe(400);
    expect(payload.properties.error_class).toBe('TypeError');
    expect(payload.properties).not.toHaveProperty('collection');
  });

  it('reports 5xx responses written without throwing', () => {
    const { middleware, send } = loadMiddleware();

    run(middleware, requestEvent({ status: 502 }));
    run(middleware, requestEvent({ status: 200 }));

    expect(sentPayloads(send).map(payload => payload.properties.status)).toEqual([502]);
  });

  it('re-throws the original error when reporting fails', () => {
    const { middleware } = loadMiddleware(
      vi.fn(() => {
        throw new Error('timeout');
      })
    );
    const original = apiError(500);

    expect(
      run(
        middleware,
        requestEvent({
          next: () => {
            throw original;
          },
        })
      )
    ).toBe(original);
  });
});
