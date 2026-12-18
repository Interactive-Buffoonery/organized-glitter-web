import { readFile } from 'node:fs/promises';
import { text } from 'node:stream/consumers';
import { chromium } from '@playwright/test';
import { sanitizePostHtml } from '../blog/src/lib/content.mjs';
import { renderPost } from '../server/live-blog.js';

const source = await text(process.stdin);
if (!source.trim()) throw new Error('Pipe the WordPress block HTML into this command.');
const sourceOrigin = new URL(
  process.env.WORDPRESS_API_URL || 'https://updates.organizedglitter.app'
).origin;
const site = 'https://preview.invalid';
const template = await readFile('blog/dist/updates/runtime/closed/index.html', 'utf8');
const today = new Date().toISOString();
const html = renderPost(
  {
    title: process.argv[2] || 'Draft preview',
    slug: 'draft',
    publishedAt: today,
    modifiedAt: today,
    displayDate: today.slice(0, 10),
    html: sanitizePostHtml(source, { sourceOrigin, postLinks: new Map() }),
    id: 0,
  },
  { site, views: { closed: template } }
);

const screenshot = process.argv[3];
const browser = await chromium.launch({ headless: Boolean(screenshot) });
try {
  const page = await browser.newPage({ viewport: null, serviceWorkers: 'block' });
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === site && url.pathname === '/updates/draft/') {
      return route.fulfill({ contentType: 'text/html', body: html });
    }
    if (
      url.origin === site &&
      /^\/updates\/(?:_astro\/[\w.-]+\.(?:css|woff2?)|theme\.js)$/.test(url.pathname)
    ) {
      return route.fulfill({ path: 'blog/dist' + url.pathname });
    }
    if (url.origin === site && url.pathname === '/images/logo.png') {
      return route.fulfill({ path: 'public/images/logo.png' });
    }
    if (request.resourceType() === 'image' && url.protocol === 'https:' && url.origin !== site)
      return route.continue();
    if (
      url.protocol === 'https:' &&
      ['www.youtube-nocookie.com', 'i.ytimg.com', 'www.youtube.com'].includes(url.hostname)
    )
      return route.continue();
    return route.abort();
  });
  await page.goto(site + '/updates/draft/', { waitUntil: 'domcontentloaded' });
  if (screenshot) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.querySelectorAll('.post-content img'), image => {
          image.loading = 'eager';
          return image.decode().catch(() => {});
        })
      );
    });
    await page
      .locator('.post-paper')
      .screenshot({ path: screenshot, style: '.site-header { position: static !important; }' });
  } else {
    await page.waitForEvent('close', { timeout: 0 });
  }
} finally {
  await browser.close();
}
