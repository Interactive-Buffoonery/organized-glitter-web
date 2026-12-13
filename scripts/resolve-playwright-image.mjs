import { appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

export async function resolvePlaywrightImage(
  version,
  { fetchFn = fetch, sleepFn = setTimeout } = {}
) {
  if (
    typeof version !== 'string' ||
    version !== version.trim() ||
    !/^\d+\.\d+\.\d+$/.test(version)
  ) {
    throw new Error('Playwright image requires an exact stable package version.');
  }
  const image = `mcr.microsoft.com/playwright:v${version}-noble`;
  const url = `https://mcr.microsoft.com/v2/playwright/manifests/v${version}-noble`;

  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = await fetchFn(url, {
        method: 'HEAD',
        headers: {
          Accept:
            'application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.index.v1+json',
        },
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      if (attempt === 2) throw new Error(`Could not resolve ${image}.`, { cause: error });
      await sleepFn(1000 * (attempt + 1));
      continue;
    }

    if (response.ok) {
      const digest = response.headers.get('docker-content-digest');
      if (
        typeof digest !== 'string' ||
        digest.length !== 71 ||
        !/^sha256:[a-f0-9]{64}$/.test(digest)
      ) {
        throw new Error(`Registry returned an invalid image digest for ${image}.`);
      }
      return `${image}@${digest}`;
    }

    if ((response.status !== 429 && response.status < 500) || attempt === 2) {
      throw new Error(`Cannot resolve ${image}: HTTP ${response.status}.`);
    }
    await sleepFn(1000 * (attempt + 1));
  }
}

export function lockedPlaywrightVersion(cwd = process.cwd()) {
  const output = execFileSync(
    'pnpm',
    ['list', '--lockfile-only', '--depth=0', '--json', '@playwright/test'],
    { cwd, encoding: 'utf8' }
  );
  const [project] = JSON.parse(output);
  const version = project?.devDependencies?.['@playwright/test']?.version;
  if (!version) throw new Error('Missing @playwright/test version in pnpm-lock.yaml.');
  return version;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const image = await resolvePlaywrightImage(lockedPlaywrightVersion());
    console.log(image);
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `image=${image}\n`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
