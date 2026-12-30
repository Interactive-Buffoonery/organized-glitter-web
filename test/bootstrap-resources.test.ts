import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Recovery = {
  start: (config: {
    entry: string;
    resources: string[];
    graphs?: Record<string, string[]>;
  }) => Promise<void>;
  recoverChunk: (error: Error) => Promise<boolean>;
  readonly state: string;
};

// The loader is a classic inline script, so it is run from source rather than imported.
const source = readFileSync(resolve(process.cwd(), 'public/js/bootstrap-resources.js'), 'utf8');
const entry = '/assets/main.js';
const resources = Array.from({ length: 9 }, (_, index) => `/assets/dep-${index}.js`);

// jsdom has no fetch. Requests stay open until a test answers them with a real Response.
type OpenRequest = {
  url: string;
  cache: RequestCache;
  answer: (response: Response) => void;
  aborted: boolean;
};
let requests: OpenRequest[];
let recovery: Recovery;

const script = (body: BodyInit = 'ok') =>
  new Response(body, { headers: { 'Content-Type': 'text/javascript' } });
const page = () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } });
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const open = () => requests.filter(request => !request.aborted);
const answerOpen = async (from = 0) => {
  for (const request of open().slice(from)) request.answer(script());
  await tick();
};

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="root"></div>';
  requests = [];
  vi.stubGlobal(
    'fetch',
    (url: string, { cache, signal }: { cache: RequestCache; signal: AbortSignal }) =>
      new Promise<Response>((answer, reject) => {
        const request = { url, cache, answer, aborted: false };
        requests.push(request);
        signal.addEventListener('abort', () => {
          request.aborted = true;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      })
  );
  new Function(source)();
  const host = window as unknown as { __OG_RESOURCE_RECOVERY__: Recovery };
  recovery = host.__OG_RESOURCE_RECOVERY__;
});

afterEach(() => {
  delete (window as unknown as { __OG_RESOURCE_RECOVERY__?: Recovery }).__OG_RESOURCE_RECOVERY__;
  document.head.querySelectorAll('[data-og-bootstrap], link').forEach(node => node.remove());
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('keeps at most four startup requests open and runs the app after the last file', async () => {
  void recovery.start({ entry, resources });
  await tick();
  expect(requests).toHaveLength(4);
  requests[0].answer(script());
  await tick();
  expect(requests).toHaveLength(5);
  await answerOpen();
  await answerOpen();
  expect(requests.map(request => request.url)).toStrictEqual([...resources, entry]);
  expect(document.querySelector('script[data-og-bootstrap]')).toBeNull();
  await answerOpen();
  expect(document.querySelector('script[data-og-bootstrap]')?.getAttribute('src')).toBe(entry);
});

it('waits out Retry-After, loads one file at a time and pauses before the app after a 429', async () => {
  void recovery.start({ entry, resources });
  await tick();
  requests[0].answer(new Response('', { status: 429, headers: { 'Retry-After': '5' } }));
  await tick();
  await answerOpen(1);
  await tick(4900);
  expect(requests).toHaveLength(4);
  await tick(400);
  expect(requests).toHaveLength(5);
  expect(requests[4].url).toBe(resources[0]);
  for (let count = 5; count < 11; count += 1) {
    expect(requests).toHaveLength(count);
    requests[count - 1].answer(script());
    await tick();
  }
  await answerOpen();
  await tick(2900);
  expect(recovery.state).toBe('loading');
  await tick(200);
  expect(recovery.state).toBe('started');
});

it('stops every startup request as soon as one file is missing', async () => {
  const failed = vi.fn();
  window.addEventListener('og:resource-failure', failed, { once: true });
  void recovery.start({ entry, resources });
  await tick();
  requests[1].answer(new Response('', { status: 404 }));
  await tick();
  expect(failed).toHaveBeenCalledTimes(1);
  expect([0, 2, 3].map(index => requests[index].aborted)).toStrictEqual([true, true, true]);
  await tick(60_000);
  expect(requests).toHaveLength(4);
});

it('refetches a web page sent in place of a file, then loads one file at a time and pauses', async () => {
  void recovery.start({ entry, resources });
  await tick();
  requests[0].answer(page());
  await tick();
  await answerOpen(1);
  await tick(900);
  expect(requests).toHaveLength(4);
  await tick(400);
  for (let count = 5; count <= 11; count += 1) {
    expect(requests).toHaveLength(count);
    requests[count - 1].answer(script());
    await tick();
  }
  // The page may be in the browser cache, so only that file skips it.
  expect(requests.slice(4).map(({ url, cache }) => [url, cache])).toStrictEqual([
    [resources[0], 'reload'],
    ...[...resources.slice(4), entry].map(url => [url, 'default']),
  ]);
  await tick(2900);
  expect(recovery.state).toBe('loading');
  await tick(200);
  expect(recovery.state).toBe('started');
});

it('fails after one retry when a web page is still sent in place of a file', async () => {
  void recovery.start({ entry, resources });
  await tick();
  requests[0].answer(page());
  await tick();
  await answerOpen(1);
  await tick(1300);
  requests[4].answer(page());
  await tick();
  expect(recovery.state).toBe('failed');
  await tick(60_000);
  expect(requests).toHaveLength(5);
});

it('gives stylesheets time to apply when the pause runs past the 60 second window', async () => {
  void recovery.start({ entry, resources: ['/assets/main.css'] });
  await tick();
  requests[0].answer(new Response('', { status: 429, headers: { 'Retry-After': '57' } }));
  requests[1].answer(script());
  await tick(57_300);
  requests[2].answer(new Response('ok', { headers: { 'Content-Type': 'text/css' } }));
  await tick(3100);
  // jsdom does not load stylesheets, so the test reports the load.
  document.head.querySelector('link[href="/assets/main.css"]')?.dispatchEvent(new Event('load'));
  await tick();
  expect(requests).toHaveLength(3);
  expect(recovery.state).toBe('started');
});

it('keeps a slow file that is still arriving and drops it once it only trickles', async () => {
  let body!: ReadableStreamDefaultController<Uint8Array>;
  void recovery.start({ entry, resources: [] });
  await tick();
  requests[0].answer(script(new ReadableStream({ start: controller => void (body = controller) })));
  for (let second = 0; second < 21; second += 7) {
    await tick(7000);
    body.enqueue(new Uint8Array(4096));
  }
  await tick(4000);
  body.enqueue(new Uint8Array([1]));
  await tick(3900);
  expect(requests[0].aborted).toBe(false);
  await tick(200);
  expect(requests[0].aborted).toBe(true);
});

it('gives the app 30 seconds after a slow download before showing the error card', async () => {
  document.body.insertAdjacentHTML('beforeend', '<div id="app-error"></div>');
  new Function(readFileSync(resolve(process.cwd(), 'public/js/loading.js'), 'utf8'))();
  const card = () => document.getElementById('app-error')?.style.display;
  let body!: ReadableStreamDefaultController<Uint8Array>;
  void recovery.start({ entry, resources: [] });
  await tick();
  requests[0].answer(script(new ReadableStream({ start: controller => void (body = controller) })));
  for (let second = 0; second < 35; second += 7) {
    await tick(7000);
    body.enqueue(new Uint8Array(4096));
  }
  body.close();
  await tick();
  expect(recovery.state).toBe('started');
  await tick(29_000);
  expect(card()).toBe('');
  await tick(2000);
  expect(card()).toBe('flex');
});

it('repairs every file the page asked for, one at a time, before a single reload', async () => {
  // jsdom cannot navigate, so the reload budget records each reload.
  for (const name of ['page.css', 'form.js', 'missing.js']) {
    document.head.insertAdjacentHTML(
      'beforeend',
      `<link rel="modulepreload" href="/assets/${name}">`
    );
  }
  const failure = (name: string) =>
    new Error(`Failed to fetch dynamically imported module: ${window.location.origin}${name}`);
  window.sessionStorage.setItem('og-resource-reloads-v1', '{"attempts":0}');
  const config = {
    entry,
    resources: [],
    graphs: { '/assets/page.js': [], '/assets/other.js': [] },
  };
  void recovery.start(config);
  await tick();
  await answerOpen();
  requests = [];

  const results = Promise.all([
    recovery.recoverChunk(failure('/assets/page.js')),
    recovery.recoverChunk(failure('/assets/other.js')),
  ]);
  await tick();
  expect(requests.map(({ url }) => url)).toStrictEqual(['/assets/page.js', '/assets/other.js']);
  await answerOpen();
  for (let count = 3; count <= 7; count += 1) {
    expect(requests).toHaveLength(count);
    expect(window.sessionStorage.getItem('og-resource-reloads-v1')).toBe('{"attempts":0}');
    const { url, answer } = requests[count - 1];
    const type = url.endsWith('.css') ? 'text/css' : 'text/javascript';
    const status = url.includes('missing') ? 404 : 200;
    answer(new Response('ok', { status, headers: { 'Content-Type': type } }));
    await tick();
  }
  expect(requests.slice(2).map(({ url }) => url)).toStrictEqual(
    ['page.js', 'other.js', 'page.css', 'form.js', 'missing.js'].map(name => `/assets/${name}`)
  );
  expect(window.sessionStorage.getItem('og-resource-reloads-v1')).toBe('{"attempts":1}');
  await results;
});

it.each([
  { second: 'the file', answer: script, reloads: '{"attempts":1}', requested: 3 },
  { second: 'a web page again', answer: page, reloads: null, requested: 2 },
])(
  'refetches a page file once when a web page came back, then gets $second',
  async ({ answer, reloads, requested }) => {
    void recovery.start({ entry, resources: [], graphs: { '/assets/page.js': [] } });
    await tick();
    await answerOpen();
    requests = [];
    const url = `${window.location.origin}/assets/page.js`;
    void recovery.recoverChunk(new Error(`Failed to fetch dynamically imported module: ${url}`));
    await tick();
    requests[0].answer(page());
    await tick(900);
    expect(requests).toHaveLength(1);
    await tick(400);
    expect(requests).toHaveLength(2);
    // The page may be in the browser cache, so the second request skips it.
    expect(requests[1].cache).toBe('reload');
    requests[1].answer(answer());
    await tick();
    await answerOpen(2);
    await tick(25_000);
    // jsdom cannot navigate, so the reload budget records each reload.
    expect(window.sessionStorage.getItem('og-resource-reloads-v1')).toBe(reloads);
    expect(requests).toHaveLength(requested);
  }
);
