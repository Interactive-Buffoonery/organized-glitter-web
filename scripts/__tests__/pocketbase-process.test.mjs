import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { stopPocketBase } from '../pocketbase-process.mjs';

it('finishes cleanup after a signal has already stopped PocketBase', async () => {
  const child = spawn(process.execPath, ['-e', 'process.kill(process.pid, "SIGTERM")']);
  await once(child, 'exit');
  expect(child.signalCode).toBe('SIGTERM');
  await stopPocketBase(child);
  expect(child.listenerCount('exit')).toBe(0);
});
