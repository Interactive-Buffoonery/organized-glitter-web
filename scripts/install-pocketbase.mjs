#!/usr/bin/env node

import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import JSZip from 'jszip';

export const POCKETBASE_VERSION = '0.43.3';
export const POCKETBASE_BASELINE_VERSION = '0.40.1';

const BASELINE_ARCHIVES = {
  'darwin-arm64': {
    archive: `pocketbase_0.40.1_darwin_arm64.zip`,
    binarySha256: '56d06ac0acc3dc5573250d90f5b710d848619614e4731e1adb1a47aab159eb85',
    sha256: 'baaa858cbade830804e37a54e5bf43800d8d77beb51c81abaec14d3d81a9a461',
  },
  'darwin-x64': {
    archive: `pocketbase_0.40.1_darwin_amd64.zip`,
    binarySha256: 'bdf85ae391f0321e722717b0126eca71195f05f3a48c43c24fcc1c4cba4b325a',
    sha256: 'c0b6ccf92ee82c1e3fc3fd88d396b7e229bbba1f628ca2888c3277f5dbc2ffa1',
  },
  'linux-arm64': {
    archive: `pocketbase_0.40.1_linux_arm64.zip`,
    binarySha256: '5ebe3101d9ca20b682b35a737d33e600957e5c4fb841b6e7101c8eb58af20627',
    sha256: '8e15eb6080de5ae7fcf789ac963d5c3c9328a491d5f7a24eb13c93a2f4bae4f1',
  },
  'linux-x64': {
    archive: `pocketbase_0.40.1_linux_amd64.zip`,
    binarySha256: 'bfdc715d14d922f3dfcb8333cc439e7eb1d44ed602456662299bf14f4d6387b8',
    sha256: '0f3442d2e57b03b56fbff0d09289e4a30b4f561a44338c38d2dcd4a1a0cfa91e',
  },
};

export const POCKETBASE_ARCHIVES = {
  'darwin-arm64': {
    archive: 'pocketbase_0.43.3_darwin_arm64.zip',
    sha256: 'e8adbd86a6cbd5893dab691979d7dd1884746b25a12666c90703f9fc3398271d',
    binarySha256: '1cec0ec6f878d2160bc93db060baae9e579c5de7342dd224f968b29c4035c21a',
  },
  'darwin-x64': {
    archive: 'pocketbase_0.43.3_darwin_amd64.zip',
    sha256: 'e18ed6c8e8335feb5a0808fb0624e3e31cf7f11300832247f68247dd4c3ee9c8',
    binarySha256: 'f2ea5bef7af8c605df1bad62e403dd5e7edb3798f408380b72fc496c3db48977',
  },
  'linux-arm64': {
    archive: 'pocketbase_0.43.3_linux_arm64.zip',
    sha256: '003b7f6a7046bd6643df71cb9f467e452b64c0a57294ba84f71966e409a7e366',
    binarySha256: '96319b863b12a16181266f2a73665992cbc57e19ee006d0cfa72845e9bff8d7b',
  },
  'linux-x64': {
    archive: 'pocketbase_0.43.3_linux_amd64.zip',
    sha256: '9e34bd66faa6fbb972d17964f980a47947c1f1e8175edaecc9ad02845f07f607',
    binarySha256: '494d72c289b71fa83df41508bc46fdda64a2a743bb7d97011fbd2e4757986dc0',
  },
};

const LEGACY_ARCHIVES = {
  'darwin-arm64': {
    archive: 'pocketbase_0.40.5_darwin_arm64.zip',
    sha256: 'd9a176e0491bc825fff88c2a4edffb07307f785ac2bd9710e82c5d223669fc17',
    binarySha256: '420d4c192368646c2209ba67c6b741de4a47b2550576dd6676228f6d5c97374c',
  },
  'darwin-x64': {
    archive: 'pocketbase_0.40.5_darwin_amd64.zip',
    sha256: '3640f0c4d9e0e5a47e321f10ddf6698508d4f20721bcf5dfb7c4192835e5105f',
    binarySha256: '918b098e28965613b47645458611fa38a394b8ba4313d9c3c85eacd19399bd10',
  },
  'linux-arm64': {
    archive: 'pocketbase_0.40.5_linux_arm64.zip',
    sha256: '570baa1c45d2fb92fc0073582b945ca0ece03cbf9837ccabf49a222f99dd02e3',
    binarySha256: '86e6a863386091b502068a58edd0f3c3b95f8fd5bd97dc00ec9c7199ec70835e',
  },
  'linux-x64': {
    archive: 'pocketbase_0.40.5_linux_amd64.zip',
    sha256: '1dbea1b01eb3dfe64953513859d01e759c96650c4e3264fa4eecd54b769382e4',
    binarySha256: '6c213b3673c74e08dce6c4c5920ebc33584b53df1edafd04591ddfa3acee76cf',
  },
};

const RELEASES = {
  '0.40.1': BASELINE_ARCHIVES,
  '0.40.5': LEGACY_ARCHIVES,
  '0.43.3': POCKETBASE_ARCHIVES,
};

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function parseInstallArgs(argv) {
  const destinationArg = argv.find(arg => arg.startsWith('--destination='));
  const destination = destinationArg
    ? path.resolve(rootDir, destinationArg.slice('--destination='.length))
    : path.join(rootDir, '.tmp', 'pocketbase-cache', POCKETBASE_VERSION, 'pocketbase');

  return { destination };
}

export function resolveArchive(
  platform = process.platform,
  arch = process.arch,
  version = POCKETBASE_VERSION
) {
  const release = RELEASES[version]?.[`${platform}-${arch}`];
  if (!release) {
    throw new Error(`PocketBase ${version} installer does not support ${platform}-${arch}.`);
  }
  return release;
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function getFileSha256(filePath) {
  return sha256(readFileSync(filePath));
}

function verifyArchive(bytes, expectedSha256) {
  const actual = sha256(bytes);
  if (actual !== expectedSha256) {
    throw new Error(
      `PocketBase archive checksum mismatch. Expected ${expectedSha256}, received ${actual}.`
    );
  }
}

const metadataPathFor = destination => `${destination}.release.json`;

export function hasVerifiedCachedBinary(destination, release) {
  if (!existsSync(destination)) return false;
  return getFileSha256(destination) === release.binarySha256;
}

export async function downloadPocketBaseArchive(url, { fetchFn = fetch, sleepFn = sleep } = {}) {
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    let response;
    try {
      response = await fetchFn(url, { signal: AbortSignal.timeout(30_000) });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
    }

    if (response && !response.ok) {
      lastError = new Error(`PocketBase download failed with HTTP ${response.status}: ${url}`);
      await response.body?.cancel();
      if (![500, 502, 503, 504].includes(response.status)) throw lastError;
    }

    if (attempt === 3) throw lastError;
    await sleepFn(250 * attempt);
  }
}

/**
 * Renames finished files into place so concurrent installs sharing one cache
 * never overwrite a binary another process is running or verifying.
 */
export function placeVerifiedBinary(binary, destination, metadata) {
  mkdirSync(path.dirname(destination), { recursive: true });
  const staged = `${destination}.${process.pid}.tmp`;
  const stagedMetadata = `${metadataPathFor(destination)}.${process.pid}.tmp`;
  try {
    writeFileSync(staged, binary);
    chmodSync(staged, 0o755);
    writeFileSync(stagedMetadata, `${JSON.stringify(metadata, null, 2)}\n`);
    // Metadata goes first: if the binary rename never happens, the old binary
    // fails its checksum on the next run and both files are rewritten.
    renameSync(stagedMetadata, metadataPathFor(destination));
    renameSync(staged, destination);
  } finally {
    rmSync(staged, { force: true });
    rmSync(stagedMetadata, { force: true });
  }
}

export async function installPocketBase({
  destination,
  fetchFn = fetch,
  sleepFn = sleep,
  platform = process.platform,
  arch = process.arch,
  version = POCKETBASE_VERSION,
} = {}) {
  if (!destination) throw new Error('PocketBase install destination is required.');

  const release = resolveArchive(platform, arch, version);
  if (hasVerifiedCachedBinary(destination, release)) return destination;

  // Releases after 0.40 are published only on the new PocketBase host.
  const downloadUrl = version.startsWith('0.40.')
    ? `https://github.com/pocketbase/pocketbase/releases/download/v${version}/${release.archive}`
    : `https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v${version}/${release.archive}`;
  const archiveBytes = await downloadPocketBaseArchive(downloadUrl, { fetchFn, sleepFn });

  verifyArchive(archiveBytes, release.sha256);

  const archive = await JSZip.loadAsync(archiveBytes);
  const executable = archive.file('pocketbase');
  if (!executable) {
    throw new Error('PocketBase archive did not contain the pocketbase executable.');
  }
  const binary = await executable.async('nodebuffer');
  if (sha256(binary) !== release.binarySha256) {
    throw new Error('Extracted PocketBase executable did not match the pinned binary checksum.');
  }

  placeVerifiedBinary(binary, destination, { version, ...release });
  return destination;
}

async function main() {
  const { destination } = parseInstallArgs(process.argv.slice(2));
  const installed = await installPocketBase({ destination });
  console.log(`PocketBase ${POCKETBASE_VERSION} ready at ${path.relative(rootDir, installed)}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
