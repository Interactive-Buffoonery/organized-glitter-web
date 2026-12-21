import { videoHeaders } from './video-headers.js';
import { normalizePosts } from '../blog/src/lib/content.mjs';
import { formatEditorialDate } from '../blog/src/lib/dates.mjs';
import { feed } from '../blog/src/lib/feed.mjs';
import {
  archiveList,
  escapeText,
  featuredImage,
  pageSize,
  sitemap,
} from '../blog/src/lib/publication.mjs';
import { fetchPublishedPosts, STATIC_BLOG_PATHS } from '../blog/src/lib/wordpress.mjs';
import { blogRequest } from './blog.js';
import { publication } from './publication-cache.js';
import { createLiveEvents } from './live-events.js';

export function renderPost(post, config) {
  const template = post.commentsOpen ? config.views.open : config.views.closed;
  const fields = {
    TITLE: escapeText(post.title),
    DESCRIPTION: escapeText(post.excerpt || post.title),
    IMAGE: escapeText(
      post.featuredMedia?.src ?? new URL('/images/social-preview-2026-12-16.jpg', config.site).href
    ),
    SLUG: post.slug,
    PUBLISHED: post.publishedAt,
    MODIFIED: post.modifiedAt,
    DATE: formatEditorialDate(post.displayDate),
    ID: String(post.id),
    FEATURE: featuredImage(post.featuredMedia),
    BODY: post.html,
  };
  // Substitute once so even literal template markers in a post remain reader content.
  return template.replace(/__OG_([A-Z]+)__/g, (_, key) => fields[key]);
}

/** @returns {(request: Request) => Promise<Response | null>} */
export function createLiveBlog(config, securityHeaders = {}) {
  const read = publication(async (revision, signal) => {
    const raw = await fetchPublishedPosts({ apiUrl: config.api, revision, signal });
    return normalizePosts(raw, new URL(config.api).origin);
  });
  const events = config.eventsParent ? createLiveEvents(config, securityHeaders) : null;
  const policy = securityHeaders['Content-Security-Policy'];
  const uploads = `https://i0.wp.com/${new URL(config.api).hostname}/wp-content/uploads/`;
  const articleHeaders = policy
    ? { 'Content-Security-Policy': policy.replace(/(^|;\s*)img-src /, `$1img-src ${uploads} `) }
    : {};
  return async request => {
    const { pathname, search } = new URL(request.url);
    if (events && (pathname === '/events' || pathname.startsWith('/events/')))
      return events.handle(request);
    if (
      pathname !== '/api/blog/comments' &&
      pathname !== '/sitemap.xml' &&
      !pathname.startsWith('/updates')
    )
      return null;
    const comments = pathname === '/api/blog/comments';
    const archive = /^\/updates(?:\/page\/([1-9]\d*))?\/?$/.exec(pathname);
    const slug = /^\/updates\/([a-z0-9][a-z0-9._~-]*)\/?$/.exec(pathname)?.[1];
    const rss = pathname === '/updates/rss.xml';
    const xml = pathname === '/sitemap.xml' || pathname === '/updates/sitemap.xml';
    if (!comments && !archive && !slug && !xml) return null;
    if (STATIC_BLOG_PATHS.has(slug)) return null;
    const respond = (body, status = 200, headers = {}) =>
      new Response(request.method === 'HEAD' ? null : body, {
        status,
        headers: {
          ...securityHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          ...headers,
        },
      });
    if (!comments && !['GET', 'HEAD'].includes(request.method))
      return respond(null, 405, { Allow: 'GET, HEAD' });
    const posts = (await read(!comments))?.value;
    if (!posts) {
      if (comments)
        return Response.json(
          { ok: false },
          { status: 503, headers: { 'Cache-Control': 'no-store' } }
        );
      return respond('Updates are temporarily unavailable. Please try again shortly.', 503, {
        'Retry-After': '5',
      });
    }
    if (comments) {
      return blogRequest(request, {
        ...config,
        posts: posts.map(post => post.id),
        open: posts.filter(post => post.commentsOpen).map(post => post.id),
      });
    }
    if (rss || xml) {
      const body = rss
        ? await (await feed(posts, config.site)).text()
        : sitemap(
            posts,
            events && pathname === '/sitemap.xml'
              ? [...config.pages, ...(await events.sitemapPaths())]
              : config.pages,
            config.site,
            pathname === '/sitemap.xml' ? config.appSitemap : undefined
          );
      return respond(body, 200, {
        'Content-Type': rss
          ? 'application/rss+xml; charset=utf-8'
          : 'application/xml; charset=utf-8',
      });
    }
    const page = Number(archive?.[1] ?? 1);
    const post = slug && posts.find(item => item.slug === slug);
    if (archive ? page > Math.max(1, Math.ceil(posts.length / pageSize)) : !post) {
      return respond(config.notFound, 404);
    }
    if (!pathname.endsWith('/') || archive?.[1] === '1') {
      return respond(null, 308, {
        Location: (archive?.[1] === '1' ? '/updates/' : pathname + '/') + search,
      });
    }
    if (post) {
      const headers = post.html.includes('<iframe ')
        ? videoHeaders(articleHeaders)
        : articleHeaders;
      return respond(renderPost(post, config), 200, headers);
    }
    const template = page === 1 ? config.views.index : config.views.archive;
    return respond(
      template
        .replaceAll('__OG_PAGE__', String(page))
        .replace('__OG_LIST__', () => archiveList(posts, page))
    );
  };
}
