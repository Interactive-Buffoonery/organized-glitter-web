import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Recovery = {
  start: (config: { entry: string; resources: string[] }) => Promise<void>;
  readonly state: string;
};

// The loader is a classic inline script, so it is run from source rather than imported.
const source = readFileSync(resolve(process.cwd(), 'public/js/bootstrap-resources.js'), 'utf8');
const entry = '/assets/main.js';
const resources = Array.from({ length: 9 }, (_, index) => `/assets/dep-${index}.js`);

// jsdom has no fetch. Requests stay open until a test answers them with a real Response.
type OpenRequest = { url: string; answer: (response: Response) => void; aborted: boolean };
let requests: OpenRequest[];
let recovery: Recovery;

const script = (body: BodyInit = 'ok') =>
  new Response(body, { headers: { 'Content-Type': 'text/javascript' } });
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
    (url: string, { signal }: { signal: AbortSignal }) =>
      new Promise<Response>((answer, reject) => {
        const request = { url, answer, aborted: false };
        requests.push(request);
        signal.addEventListener('abort', () => {
          request.aborted = true;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      })
  );
  new Function(source)();
  const page = window as unknown as { __OG_RESOURCE_RECOVERY__: Recovery };
  recovery = page.__OG_RESOURCE_RECOVERY__;
});

afterEach(() => {
  delete (window as unknown as { __OG_RESOURCE_RECOVERY__?: Recovery }).__OG_RESOURCE_RECOVERY__;
  document.head.querySelectorAll('[data-og-bootstrap]').forEach(node => node.remove());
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

it('keeps a slow file that is still arriving and drops it once it stalls', async () => {
  let body!: ReadableStreamDefaultController<Uint8Array>;
  void recovery.start({ entry, resources: [] });
  await tick();
  requests[0].answer(script(new ReadableStream({ start: controller => void (body = controller) })));
  for (let second = 0; second < 21; second += 7) {
    await tick(7000);
    body.enqueue(new Uint8Array([1]));
  }
  await tick(7900);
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
    body.enqueue(new Uint8Array([1]));
  }
  body.close();
  await tick();
  expect(recovery.state).toBe('started');
  await tick(29_000);
  expect(card()).toBe('');
  await tick(2000);
  expect(card()).toBe('flex');
});
