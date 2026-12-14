import { expect, it, vi } from 'vitest';

import { startWordPressFixture } from '../e2e/blog/wordpress-fixture.mjs';
import { createLiveBlog } from './live-blog.js';

const site = 'https://site.example.test';
const config = {
  site,
  appSitemap: '<urlset><url><loc>https://site.example.test/about</loc></url></urlset>',
  pages: ['/updates/privacy-policy/'],
  views: {
    index: '__OG_LIST__',
    archive: '__OG_LIST__',
    closed: '<h1>__OG_TITLE__</h1>__OG_BODY__',
    open: '<h1>__OG_TITLE__</h1>__OG_BODY__',
  },
};
const request = (path, init) => new Request(site + path, init);

it('allows WordPress CDN uploads only in the article image policy', async () => {
  const fixture = await startWordPressFixture();
  try {
    const policy = "script-src 'self'; img-src 'self' data:; frame-src 'none';";
    const serve = createLiveBlog(
      { ...config, api: fixture.url },
      { 'Content-Security-Policy': policy }
    );
    const article = await serve(request('/updates/glitter-and-tea/'));
    expect(article.headers.get('Content-Security-Policy')).toBe(
      "script-src 'self'; img-src https://i0.wp.com/127.0.0.1/wp-content/uploads/ 'self' data:; frame-src 'none';"
    );
    const archive = await serve(request('/updates/'));
    expect(archive.headers.get('Content-Security-Policy')).toBe(policy);
  } finally {
    await fixture.close();
  }
});

it('serves new posts across the archive, direct links and feeds without a build', async () => {
  const fixture = await startWordPressFixture();
  try {
    const serve = createLiveBlog({ ...config, api: fixture.url });
    const article = '/updates/glitter-and-tea/';
    const page = await serve(request(article));
    const html = await page.text();
    expect(html).toContain('<h1>A Glitter &amp; Tea Update</h1>');
    expect(html).toContain('<em>emphasis</em>');
    expect(html).not.toContain('unsafeFixture');
    for (const path of ['/updates/', '/updates/rss.xml', '/updates/sitemap.xml', '/sitemap.xml']) {
      const response = await serve(request(path));
      expect(await response.text(), path).toContain(article);
    }
    const older = await serve(request('/updates/page/2/'));
    expect(await older.text()).toContain('/updates/older-note-12/');
    const sitemap = await serve(request('/sitemap.xml'));
    expect(await sitemap.text()).toContain('https://site.example.test/about');
    const closed = await serve(
      request('/api/blog/comments?post=102', {
        method: 'POST',
        headers: { origin: site, 'content-type': 'application/json' },
      })
    );
    expect(closed.status).toBe(403);
  } finally {
    await fixture.close();
  }
});

it('drops withdrawn posts and their comment access even if they existed at build time', async () => {
  const fixture = await startWordPressFixture('empty');
  try {
    const serve = createLiveBlog({ ...config, api: fixture.url, posts: [101], open: [101] });
    for (const path of ['/updates/glitter-and-tea/', '/api/blog/comments?post=101']) {
      expect((await serve(request(path))).status, path).toBe(404);
    }
    expect(await (await serve(request('/updates/'))).text()).toContain(
      'No updates have been published yet.'
    );
  } finally {
    await fixture.close();
  }
});

it('bounds how long a previously public article can survive a WordPress outage', async () => {
  // Advance only wall time so real HTTP requests keep working.
  const fixture = await startWordPressFixture();
  let closed = false;
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const serve = createLiveBlog({ ...config, api: fixture.url });
    const article = '/updates/glitter-and-tea/';
    expect((await serve(request(article))).status).toBe(200);
    await fixture.close();
    closed = true;
    vi.setSystemTime(Date.now() + 61_000);
    expect((await serve(request(article))).status).toBe(200);
    expect((await serve(request('/api/blog/comments?post=101'))).status).toBe(503);
    vi.setSystemTime(Date.now() + 300_000);
    expect((await serve(request(article))).status).toBe(503);
  } finally {
    vi.useRealTimers();
    if (!closed) await fixture.close();
  }
});
