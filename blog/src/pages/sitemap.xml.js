import { pages, posts } from '../lib/snapshot.mjs';
import { siteOrigin } from '../lib/deployment.mjs';
import { sitemap } from '../lib/publication.mjs';

export function GET() {
  const paths = pages.filter(page => page.slug !== 'subscription-confirmed').map(page => page.url);
  return new Response(sitemap(posts, paths, siteOrigin), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
