import { spawnSync } from 'node:child_process';

import { expect, it } from 'vitest';

const runner = new URL('../run-backend-suites.mjs', import.meta.url).href;
const node = (name, source) => ({ name, command: process.execPath, args: ['-e', source] });

const run = suites =>
  spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { runSuites } from ${JSON.stringify(runner)};
       await runSuites(${JSON.stringify(suites)}, { concurrency: 2 });`,
    ],
    { encoding: 'utf8' }
  );

it('runs every suite and exits nonzero naming each one that fails', () => {
  const passes = node('passes', 'console.log("pass detail")');
  const result = run([
    node('exits', 'console.error("exit detail"); process.exit(3)'),
    node('killed', 'process.kill(process.pid, "SIGKILL")'),
    { name: 'missing', command: '/nonexistent/suite', args: [] },
    passes,
  ]);

  expect(result.stderr).toContain('Backend suites failed: exits, killed, missing\n');
  expect(result.stdout).toContain('exit detail');
  expect(result.stdout).toContain('pass detail');
  expect(result.status).toBe(1);
  expect(run([passes]).status).toBe(0);
});
