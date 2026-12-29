import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { stopPocketBase, initializePocketBase } from '../pocketbase-process.mjs';

it('finishes cleanup after a signal has already stopped PocketBase', async () => {
  const child = spawn(process.execPath, ['-e', 'process.kill(process.pid, "SIGTERM")']);
  await once(child, 'exit');
  expect(child.signalCode).toBe('SIGTERM');
  await stopPocketBase(child);
  expect(child.listenerCount('exit')).toBe(0);
});

it('stops the child before propagating a startup failure', async () => {
  const child = spawn(process.execPath, ['-e', 'process.stdin.resume()']);
  try {
    const failure = new Error('schema import failed');
    await expect(
      initializePocketBase(child, async () => {
        throw failure;
      })
    ).rejects.toBe(failure);
    expect(child.signalCode).toBe('SIGTERM');
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
});
