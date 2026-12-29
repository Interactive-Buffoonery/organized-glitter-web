import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const storageStatePath = (value = process.env.E2E_STORAGE_STATE || 'e2e/.auth/user.json') =>
  path.resolve(rootDir, value);

export const hostedStorageStatePath = storageStatePath(process.env.E2E_STORAGE_STATE);
