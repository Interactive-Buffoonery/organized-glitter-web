import { expect, it } from 'vitest';
import { sanitizePostHtml } from '../blog/src/lib/content.mjs';

const article = html =>
  sanitizePostHtml(html, { sourceOrigin: 'https://updates.example.org', postLinks: new Map() });

it('preserves layout, typography and links without letting blocks cover the site', () => {
  const html = article(
    '<figure class="wp-block-gallery columns-3 is-cropped unknown">' +
      '<figure class="wp-block-image alignright is-style-rounded"><img src="/kit.jpg" style="width:180px;border-radius:8px;aspect-ratio:1;position:fixed"></figure></figure>' +
      '<div class="wp-block-columns"><div class="wp-block-column" style="flex-basis:40%">' +
      '<details><summary>Colors</summary><mark style="color:#c0ffee;background-image:url(https://example.org)">Mint</mark></details></div></div>' +
      '<a class="wp-block-button__link" href="/next" target="_blank" rel="opener">Next</a>'
  );
  expect(html).toContain('wp-block-gallery columns-3 is-cropped');
  expect(html).toContain('alignright is-style-rounded');
  expect(html).toContain('width:180px;border-radius:8px;aspect-ratio:1');
  expect(html).toContain('class="wp-block-column" style="flex-basis:40%"');
  expect(html).toContain(
    '<details><summary>Colors</summary><mark style="color:#c0ffee">Mint</mark>'
  );
  expect(html).toContain('target="_blank" rel="noopener noreferrer"');
  expect(html).not.toMatch(/unknown|fixed|background-image/);
});

it('embeds YouTube players without accepting arbitrary frames or player attributes', () => {
  const html = article(
    '<iframe src="https://www.youtube.com/embed/CRzIQbnZ9Ao?feature=oembed" srcdoc="bad"></iframe>' +
      '<iframe src="https://www.youtube.com.example.org/embed/CRzIQbnZ9Ao"></iframe>' +
      '<iframe src="https://www.youtube.com/redirect?q=bad"></iframe>'
  );
  expect(html).toContain('src="https://www.youtube-nocookie.com/embed/CRzIQbnZ9Ao"');
  expect(html.match(/<iframe/g)).toHaveLength(1);
  expect(html).not.toMatch(/srcdoc|redirect|example.org/);
});

it('finds the video after other parameters in a WordPress YouTube block', () => {
  const html = article(
    '<div class="wp-block-embed__wrapper">https://www.youtube.com/watch?feature=oembed&amp;v=CRzIQbnZ9Ao</div>'
  );
  expect(html).toContain('src="https://www.youtube-nocookie.com/embed/CRzIQbnZ9Ao"');
});
