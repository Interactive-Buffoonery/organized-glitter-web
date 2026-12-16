import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { build } from 'vite';

import {
  createLocalBuildRequestHandler,
  installGracefulShutdown,
} from '../server/local-build-server.js';
import { checkApp, testBackend } from './e2e-targets.mjs';

const app = new URL(checkApp(process.env.VITE_APP_URL, false));
process.env.VITE_POCKETBASE_URL = testBackend(process.env.VITE_POCKETBASE_URL);
const port = Number(app.port || 80);
const staticDir = resolve('.tmp', 'playwright-app', String(port));
await build({ build: { outDir: staticDir, emptyOutDir: true }, logLevel: 'warn' });
const server = createServer(createLocalBuildRequestHandler({ staticDir }));
server.listen(port, app.hostname.replace(/^\[|\]$/g, ''));
installGracefulShutdown(server);
