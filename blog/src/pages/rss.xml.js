import { posts } from '../lib/snapshot.mjs';
import { feed } from '../lib/feed.mjs';

export function GET(context) {
  return feed(posts, context.site);
}
