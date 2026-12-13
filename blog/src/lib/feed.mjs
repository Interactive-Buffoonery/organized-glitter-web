import rss from '@astrojs/rss';

export function feed(posts, site) {
  return rss({
    title: 'Organized Glitter updates',
    description: 'News and notes from Organized Glitter.',
    site,
    items: posts.map(post => ({
      title: post.title,
      description: post.excerpt,
      pubDate: new Date(post.publishedAt),
      link: post.url,
    })),
    customData: '<language>en-us</language>',
  });
}
