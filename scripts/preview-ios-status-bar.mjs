import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { createLocalBuildRequestHandler } from '../server/local-build-server.js';

const workspace = mkdtempSync(join(tmpdir(), 'og-status-bar-'));
const candidate = join(workspace, 'candidate');
const control = join(workspace, 'control');
const servers = [];

async function serve(staticDir) {
  const handler = createLocalBuildRequestHandler({ staticDir });
  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    return handler(req, res);
  });
  servers.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

try {
  process.env.VITE_APP_URL = 'http://127.0.0.1';
  process.env.VITE_POCKETBASE_URL = 'http://127.0.0.1:8090';
  process.env.VITE_APP_VERSION = 'status-bar-preview';
  await build({
    build: { outDir: candidate, emptyOutDir: false, sourcemap: false },
    logLevel: 'warn',
  });

  const manifest = JSON.parse(await readFile(join(candidate, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/login');
  await cp(candidate, control, { recursive: true });
  for (const file of ['index.html', 'app.html']) {
    const html = await readFile(join(candidate, file), 'utf8');
    assert.match(html, /viewport-fit=cover/);
    const before = html
      .replace(/<meta name="apple-mobile-web-app-capable" content="yes"\s*\/?>/, '')
      .replace(
        /<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"\s*\/?>/,
        ''
      );
    assert.doesNotMatch(before, /name="apple-mobile-web-app-(capable|status-bar-style)"/);
    await writeFile(join(control, file), before);
  }

  for (const [name, dir] of [
    ['Before', control],
    ['After', candidate],
  ]) {
    const origin = await serve(dir);
    for (const path of ['/', manifest.start_url]) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200);
      const html = await response.text();
      for (const tag of ['apple-mobile-web-app-capable', 'apple-mobile-web-app-status-bar-style']) {
        assert.equal(html.includes(`name="${tag}"`), dir === candidate, `${name} ${path}: ${tag}`);
      }
    }
    console.log(`${name}: ${origin}${manifest.start_url}`);
  }
  console.log('Install both in iOS Safari with Open as Web App enabled. Press Ctrl+C to stop.');
  await new Promise(resolve => {
    process.on('SIGINT', resolve);
    process.on('SIGTERM', resolve);
  });
} finally {
  for (const server of servers) server.close();
  rmSync(workspace, { recursive: true, force: true });
}
