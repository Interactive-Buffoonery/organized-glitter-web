import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { pageSize } from './publication.mjs';

const snapshot = JSON.parse(readFileSync(resolve(process.cwd(), '.generated/posts.json'), 'utf8'));

export const posts = snapshot.posts;
export const pages = snapshot.pages;
export const sourceOrigin = snapshot.sourceOrigin;
export const frameUrl = snapshot.frameUrl;
export const pageCount = Math.max(1, Math.ceil(posts.length / pageSize));
