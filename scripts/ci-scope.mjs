import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { browserSpecInventory } from '../e2e/ci/browser-inventory.mjs';

const zeroSha = /^0+$/;

export const BROAD_CI_BASE = '04789b9d000e6eb1390ca2a6ae60f855a3b1fca6';

const git = args => {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${(result.stderr || '').trim()}`);
  }
  return result.stdout;
};

const requireValue = (value, label) => {
  if (!value) throw new Error(`${label} is required.`);
  return value;
};

export function resolveComparison({
  eventName,
  pullRequestBaseSha,
  mergeGroupBaseSha,
  pushBeforeSha,
  explicitBase,
  branchCreationBase,
  headSha,
}) {
  const head = requireValue(headSha, 'CI head SHA');
  if (eventName === 'pull_request') {
    const base = requireValue(pullRequestBaseSha, 'Pull request base SHA');
    return { base, head, range: `${base}...${head}` };
  }
  if (eventName === 'merge_group') {
    const base = requireValue(mergeGroupBaseSha, 'Merge group base SHA');
    return { base, head, range: `${base}..${head}` };
  }
  if (eventName === 'push') {
    const before = requireValue(pushBeforeSha, 'Push before SHA');
    if (zeroSha.test(before)) {
      const base = requireValue(branchCreationBase, 'Branch creation baseline');
      return { base, head, range: `${base}..${head}`, branchCreation: true };
    }
    const base = before;
    return { base, head, range: `${base}..${head}` };
  }
  if (eventName === 'schedule' || eventName === 'workflow_dispatch') {
    const base = explicitBase || `${head}^`;
    return { base, head, range: `${base}..${head}` };
  }
  throw new Error(`Unsupported CI event: ${eventName || '(missing)'}.`);
}

const isBaseOnly = path =>
  (path.endsWith('.md') &&
    (!path.includes('/') || path.startsWith('docs/') || path.startsWith('e2e/'))) ||
  (path.startsWith('src/') && !path.startsWith('src/e2e/') && /\.(test|spec)\.tsx?$/.test(path));

const smokePaths = new Set([
  ...browserSpecInventory.pr.map(file => `e2e/${file}`),
  'scripts/managed-browser-inventory.json',
]);

const isAppShell = path =>
  path === 'src/sw.ts' ||
  path.startsWith('src/utils/pwa/') ||
  path === 'src/hooks/usePWAInstall.ts' ||
  path === 'src/content/not-found.json' ||
  path === 'index.html' ||
  path.startsWith('src/html/') ||
  path === 'public/_headers' ||
  path === 'public/_redirects' ||
  path === 'public/404.html' ||
  path.startsWith('public/js/');

const isSharedOrSensitive = filePath => {
  const lowerPath = filePath.toLowerCase();
  const sharedApplicationPath =
    filePath === 'src/main.tsx' ||
    filePath === 'src/App.tsx' ||
    filePath === 'src/components/layout/AppProviders.tsx' ||
    lowerPath.includes('auth') ||
    lowerPath.includes('pocketbase') ||
    lowerPath.includes('routing/') ||
    lowerPath.includes('router') ||
    /(^|[-_.])env([-_.]|$)/.test(lowerPath) ||
    lowerPath.includes('config');

  return (
    /(^|\/)(__tests__|tests?|e2e)(\/|$)/.test(filePath) ||
    /\.(test|spec)\.[^/]+$/.test(filePath) ||
    /(^|\/)[^.][^/]*\.config\.[^/]+$/.test(filePath) ||
    filePath.startsWith('.github/') ||
    filePath.startsWith('scripts/') ||
    filePath === 'package.json' ||
    filePath === 'pnpm-lock.yaml' ||
    filePath === 'tsconfig.json' ||
    filePath.startsWith('src/hooks/queries/') ||
    filePath.startsWith('src/hooks/mutations/') ||
    (filePath.startsWith('src/') && sharedApplicationPath)
  );
};

const isBackendPath = filePath =>
  filePath.startsWith('api/') ||
  filePath.startsWith('server/') ||
  filePath.startsWith('pb_hooks/') ||
  filePath.startsWith('pb_migrations/') ||
  filePath.startsWith('docs/pocketbase/') ||
  filePath === 'pocketbase';

const isBlogPath = path =>
  path.startsWith('blog/') ||
  path === 'src/blog-navigation.tsx' ||
  path === 'src/components/layout/BlogNavigation.tsx' ||
  path === 'src/components/theme/AccountThemeSync.tsx' ||
  path === 'src/lib/betaSite.ts' ||
  path === 'src/styles/palettes.css';

const isBrowserPath = filePath =>
  filePath.startsWith('src/') ||
  filePath.startsWith('public/') ||
  /\.(css|html|svg|png|jpe?g|webp|woff2?)$/i.test(filePath);

const readChangedPaths = (comparison, gitFn) =>
  gitFn(['diff', '--name-only', '--no-renames', '-z', comparison.range])
    .split('\0')
    .filter(Boolean);

export function devProfile(event, target, paths) {
  if (target !== 'dev' || !['pull_request', 'merge_group'].includes(event) || !paths.length)
    return 'full';
  const queue = event === 'merge_group';
  let smoke = false;
  let backend = false;
  for (const path of paths) {
    if (isBlogPath(path) || isAppShell(path)) return 'full';
    if (isBaseOnly(path)) continue;
    if (smokePaths.has(path)) {
      smoke = true;
      continue;
    }
    if (!isBrowserPath(path) && !isBackendPath(path)) return 'full';
    if (isBackendPath(path) || isSharedOrSensitive(path)) backend = true;
    else if (!queue) smoke = true;
  }
  if (backend) return queue && !smoke ? 'backend' : 'full';
  return smoke ? 'smoke' : 'checks';
}

export const resolveGitCommit = (ref, { fetchMissing = false, gitFn = git } = {}) => {
  try {
    return gitFn(['rev-parse', '--verify', `${ref}^{commit}`]).trim();
  } catch (error) {
    if (!fetchMissing) throw error;
    gitFn(['fetch', '--no-tags', '--depth=1', 'origin', ref]);
    return gitFn(['rev-parse', '--verify', `${ref}^{commit}`]).trim();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const rawComparison = resolveComparison({
      eventName: process.env.CI_EVENT_NAME,
      pullRequestBaseSha: process.env.CI_PULL_REQUEST_BASE_SHA,
      mergeGroupBaseSha: process.env.CI_MERGE_GROUP_BASE_SHA,
      pushBeforeSha: process.env.CI_PUSH_BEFORE_SHA,
      explicitBase: process.env.CI_EXPLICIT_BASE,
      branchCreationBase: process.env.CI_BRANCH_CREATION_BASE,
      headSha: process.env.CI_HEAD_SHA,
    });
    const base = resolveGitCommit(rawComparison.base, {
      fetchMissing: process.env.CI_EVENT_NAME === 'push',
    });
    const head = resolveGitCommit(rawComparison.head);
    const separator = process.env.CI_EVENT_NAME === 'pull_request' ? '...' : '..';
    const comparison = {
      base,
      head,
      range: `${base}${separator}${head}`,
      branchCreation: rawComparison.branchCreation === true,
    };
    const profile = devProfile(
      process.env.CI_EVENT_NAME,
      process.env.CI_TARGET_BRANCH?.replace(/^refs\/heads\//, ''),
      readChangedPaths(comparison, git)
    );
    const full = profile === 'full';
    const scope = {
      profile,
      full,
      backend: full || profile === 'backend',
      browser: full || profile === 'smoke',
    };
    const outputs = [`base_sha=${base}`, `profile=${profile}`].join('\n');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${outputs}\n`);
    process.stdout.write(`${JSON.stringify({ base, head, ...scope }, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
