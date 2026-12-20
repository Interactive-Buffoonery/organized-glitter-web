import { sanitizeSensitivePath } from '@/utils/auth/sensitivePath';

export function sanitizeAnalyticsPath(pathname: string): string {
  const path = sanitizeSensitivePath(pathname);
  if (path.startsWith('/v1/sessions/')) return '/v1/sessions/[redacted]';
  if (/^\/api\/files\//i.test(path)) return '/api/files/[redacted]';
  if (/^\/(projects|coloring)\/new\/?$/i.test(path)) return path.replace(/\/$/, '');

  const record = path.match(
    /^([/]api[/]collections[/]craft_collection(?:s|_projects|_pages)[/]records)[/][^/]+[/]?$/i
  );
  if (record) return record[1] + '/:id';
  if (/^[/]collections[/]new[/]?$/i.test(path)) return '/collections/new';
  if (/^[/]collections[/][^/]+[/]?$/i.test(path)) return '/collections/:id';

  const page = path.match(/^\/coloring\/[^/]+\/pages\/[^/]+(\/colors)?\/?$/i);
  if (page) return `/coloring/:bookId/pages/:pageId${page[1] ? '/colors' : ''}`;

  const detail = path.match(/^\/(projects|coloring)\/[^/]+(\/edit)?\/?$/i);
  if (detail) return `/${detail[1].toLowerCase()}/:id${detail[2] ? '/edit' : ''}`;

  return path;
}
