import rss from '@astrojs/rss';
import { decode, encode } from 'html-entities';

import { posts } from '../lib/snapshot.mjs';

function thumbnail(post) {
  const inline = post.html.match(/<img\b[^>]*?\ssrc="([^"]+)"/i)?.[1];
  const src = post.featuredMedia?.src || (inline && decode(inline));
  return src ? `<media:thumbnail url="${encode(src, { level: 'xml' })}" />` : undefined;
}

export function GET(context) {
  return rss({
    title: 'Organized Glitter updates',
    description: 'News and notes from Organized Glitter.',
    site: context.site,
    xmlns: { media: 'http://search.yahoo.com/mrss/' },
    items: posts.map(post => ({
      title: post.title,
      description: post.excerpt,
      pubDate: new Date(post.publishedAt),
      link: post.url,
      customData: thumbnail(post),
    })),
    customData: '<language>en-us</language>',
  });
}
