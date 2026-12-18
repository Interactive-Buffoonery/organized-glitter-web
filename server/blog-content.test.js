import { expect, it } from 'vitest';
import { sanitizePostHtml } from '../blog/src/lib/content.mjs';

it('keeps article jump targets and gallery layout without importing arbitrary styles', () => {
  const html = sanitizePostHtml(
    '<a href="#upcoming-changes">Jump ahead</a>' +
      '<h2 id="upcoming-changes" onclick="bad()">Upcoming Changes</h2>' +
      '<figure class="wp-block-gallery columns-default is-layout-flex" style="display:none">' +
      '<figure>First</figure><figure>Second</figure></figure>' +
      '<figure class="wp-block-image aligncenter size-medium">Centered</figure>',
    { sourceOrigin: 'https://updates.example.org', postLinks: new Map() }
  );
  expect(html).toContain('<a href="#upcoming-changes">Jump ahead</a>');
  expect(html).toContain('<h2 id="upcoming-changes">Upcoming Changes</h2>');
  expect(html).toContain(
    '<figure class="wp-block-gallery"><figure>First</figure><figure>Second</figure>'
  );
  expect(html).toContain('<figure class="aligncenter">Centered</figure>');
});
