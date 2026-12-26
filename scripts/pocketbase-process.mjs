import { once } from 'node:events';

export const hasExited = child => child.exitCode !== null || child.signalCode !== null;

export async function stopPocketBase(server, forceAfterMs) {
  if (!server || hasExited(server)) return;
  const exited = once(server, 'exit');
  server.kill('SIGTERM');
  const timeout = forceAfterMs && setTimeout(() => server.kill('SIGKILL'), forceAfterMs);
  try {
    await exited;
  } finally {
    clearTimeout(timeout);
  }
}

export async function initializePocketBase(server, initialize) {
  try {
    await initialize();
  } catch (error) {
    await stopPocketBase(server);
    throw error;
  }
}
