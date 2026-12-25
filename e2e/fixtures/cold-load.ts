import { expect, test as base, type BrowserContext, type Request } from '@playwright/test';
import { readFile } from 'node:fs/promises';

type ManifestChunk = {
  file: string;
  name?: string;
  imports?: string[];
  css?: string[];
};

type ResourceRequest = {
  path: string;
  query: string;
  method: string;
  type: string;
  at: number;
  injectedStatus?: number;
  status?: number;
};

type ResourceFault = {
  path: string;
  status: 429 | 404;
  failures?: number;
  retryAfter?: string;
};

export const RECOVERY_TIMEOUT = 45_000;
export const MAX_RESOURCE_REQUESTS = 8;
export const QUIET_PERIOD = 3_000;

async function readAppAssets() {
  const manifest = JSON.parse(
    await readFile(new URL('../../dist/manifest.json', import.meta.url), 'utf8')
  ) as Record<string, ManifestChunk>;
  const app =
    manifest['app.html'] ||
    manifest['index.html'] ||
    Object.values(manifest).find(chunk => chunk.name === 'main');
  expect(app, 'built manifest must expose the app module').toBeDefined();
  if (!app) throw new Error('Built app module is missing from dist/manifest.json');
  expect(app?.imports?.length, 'the app must have a real imported module to fault').toBeGreaterThan(
    0
  );

  const graph = new Set<string>();
  const styles = new Set(app.css || []);
  const visit = (key: string) => {
    const chunk = manifest[key];
    expect(chunk, `missing manifest dependency: ${key}`).toBeDefined();
    if (graph.has(chunk.file)) return;
    graph.add(chunk.file);
    for (const css of chunk.css || []) styles.add(css);
    for (const dependency of chunk.imports || []) visit(dependency);
  };
  for (const key of app.imports || []) visit(key);

  const css = [...styles].map(file => `/${file}`);
  expect(css.length, 'built app must have an initial stylesheet to fault').toBeGreaterThan(0);

  return { entry: `/${app.file}` };
}

export class ColdLoad {
  readonly requests: ResourceRequest[] = [];
  readonly requestRecords = new WeakMap<Request, ResourceRequest>();
  readonly assets: Awaited<ReturnType<typeof readAppAssets>>;
  fault: ResourceFault | undefined;

  constructor(assets: Awaited<ReturnType<typeof readAppAssets>>) {
    this.assets = assets;
  }

  requestsFor(path: string) {
    return this.requests.filter(request => request.path === path);
  }

  get documents() {
    return this.requests.filter(request => request.type === 'document');
  }

  async install(context: BrowserContext, baseURL: string) {
    const origin = new URL(baseURL).origin;
    context.on('response', response => {
      const recorded = this.requestRecords.get(response.request());
      if (recorded) recorded.status = response.status();
    });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) {
        throw new Error(`Cold-load suite attempted a non-local request to ${url.origin}`);
      }
      const recorded: ResourceRequest = {
        path: url.pathname,
        query: url.search,
        method: request.method(),
        type: request.resourceType(),
        at: Date.now(),
      };
      this.requests.push(recorded);
      this.requestRecords.set(request, recorded);
      const fault = this.fault;
      if (
        fault?.path === url.pathname &&
        this.requestsFor(fault.path).length <= (fault.failures ?? Infinity)
      ) {
        const status = fault.status;
        recorded.injectedStatus = status;
        await route.fulfill({
          status,
          contentType: 'text/plain; charset=utf-8',
          headers: {
            'Cache-Control': 'no-store',
            ...(fault.retryAfter ? { 'Retry-After': fault.retryAfter } : {}),
          },
          body: status === 429 ? 'Test resource rate limit' : 'Test missing resource',
        });
        return;
      }
      await route.continue();
    });
  }
}

export const test = base.extend<{ coldLoad: ColdLoad }>({
  coldLoad: async ({ context, baseURL }, runTest, testInfo) => {
    expect(baseURL, 'run through playwright.built-app.config.ts').toBeTruthy();
    expect(await context.storageState(), 'no cookies or auth state before navigation').toEqual({
      cookies: [],
      origins: [],
    });
    expect(context.serviceWorkers()).toHaveLength(0);
    const coldLoad = new ColdLoad(await readAppAssets());
    await coldLoad.install(context, baseURL!);
    try {
      await runTest(coldLoad);
    } finally {
      await testInfo.attach('cold-load-requests', {
        body: JSON.stringify(coldLoad.requests, null, 2),
        contentType: 'application/json',
      });
    }
  },
});
