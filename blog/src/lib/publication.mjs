import { formatEditorialDate } from './dates.mjs';

export const pageSize = 10;
export const archivePath = page => (page === 1 ? '/updates/' : `/updates/page/${page}/`);

export function escapeText(value) {
  return String(value).replace(
    /[<>&"']/g,
    c =>
      ({
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  );
}

function summary(post, featured) {
  const title = escapeText(post.title);
  const link = escapeText(post.url);
  const label = featured ? '' : ` aria-label="Read ${title}"`;
  return `<article class="post-summary${featured ? ' featured-panel' : ''}">
    <time datetime="${featured ? post.displayDate : post.publishedAt}">${formatEditorialDate(post.displayDate)}</time>
    <h2><a href="${link}">${title}</a></h2>
    ${post.excerpt ? `<p>${escapeText(post.excerpt)}</p>` : ''}
    <a class="read-link" href="${link}"${label}>${featured ? 'Read update' : 'Read post'} <span aria-hidden="true">→</span></a>
  </article>`;
}

export function archiveList(posts, page) {
  const count = Math.ceil(posts.length / pageSize);
  const items = posts.slice((page - 1) * pageSize, page * pageSize);
  if (!items.length) return '<p class="empty-state">No updates have been published yet.</p>';
  const featured = page === 1 ? summary(items.shift(), true) : '';
  const list = items.length
    ? `<div class="post-list">${items.map(item => summary(item, false)).join('')}</div>`
    : '';
  const navigation =
    count > 1
      ? `<nav class="pagination" aria-label="Updates pages">
    ${page > 1 ? `<a href="${archivePath(page - 1)}">Newer posts</a>` : '<span></span>'}
    <span>Page ${page} of ${count}</span>
    ${page < count ? `<a href="${archivePath(page + 1)}">Older posts</a>` : '<span></span>'}
  </nav>`
      : '';
  return featured + list + navigation;
}

export function featuredImage(media) {
  if (!media) return '';
  const width = media.width ? ` width="${media.width}"` : '';
  const height = media.height ? ` height="${media.height}"` : '';
  return `<figure class="featured-image"><img src="${escapeText(media.src)}" alt="${escapeText(media.alt)}"${width}${height}></figure>`;
}

export function sitemap(
  posts,
  pages,
  site,
  base = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>'
) {
  const paths = ['/updates/'];
  for (let page = 2; page <= Math.ceil(posts.length / pageSize); page++)
    paths.push(archivePath(page));
  paths.push(...posts.map(post => post.url), ...pages, '/contact');
  const entries = paths.map(
    path => `  <url><loc>${escapeText(new URL(path, site).href)}</loc></url>`
  );
  return base.replace(/<\/urlset>\s*$/, () => entries.join('\n') + '\n</urlset>');
}
