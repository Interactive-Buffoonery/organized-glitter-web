import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { createNativeSyncReport } from '../native-sync-report.mjs';

function checkout(files) {
  const directory = mkdtempDisposableSync(join(tmpdir(), 'native-sync-'));
  onTestFinished(() => directory.remove());
  const cwd = directory.path;
  execFileSync('git', ['init', '--quiet', '--initial-branch=main'], { cwd });
  const entries = Object.entries(files).map(
    ([name, text]) => `M 100644 inline ${name}\ndata ${Buffer.byteLength(text)}\n${text}\n`
  );
  execFileSync('git', ['fast-import', '--quiet'], {
    cwd,
    input: `commit refs/heads/main\ncommitter Example <example@example.com> 0 +0000\ndata 0\n${entries.join('')}\n`,
  });
  execFileSync('git', ['reset', '--hard', 'HEAD'], { cwd });
  return cwd;
}

it.each([
  ['scripts/lint-workflows.mjs', '// lint', 'no-app-pr-needed', []],
  ['src/pages/Library.tsx', 'export default 1', 'no-app-pr-needed', ['shared-web']],
  [
    'src/services/auth/iphoneOAuth.ts',
    'export default 1',
    'needs-investigation',
    ['native-bridge'],
  ],
  ['src/NewUpload.tsx', '<input type="file" />', 'needs-investigation', ['native-bridge']],
  ['pb_hooks/example.js', '// hook', 'needs-investigation', ['backend-behavior']],
])('classifies %s against the current Capacitor shell', async (file, text, outcome, kinds) => {
  const root = checkout({ 'docs/pocketbase/collections.schema.json': '[]' });
  const nativeRoot = checkout({
    'capacitor.config.json': '{"webDir":"www"}',
    'ios/Bridge/CapacitorView.swift': 'let channel = "glitterLogin"',
  });
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);

  const report = await createNativeSyncReport({ root, nativeRoot, base: 'HEAD' });

  expect(report.outcome).toBe(outcome);
  expect(report.findings.map(finding => finding.kind)).toStrictEqual(kinds);
});
