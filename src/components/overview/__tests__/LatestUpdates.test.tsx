import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { parseUpdates } from '@/lib/latestPosts';
import { UpdatesPopover } from '../LatestUpdates';

it('keeps the two latest local articles and skips links outside the blog', () => {
  const feed = [
    'https://other.example/updates/no/',
    'https://og.test/updates/one/',
    '/updates/two/',
    '/updates/three/',
  ]
    .map(
      link =>
        `<item><title>Arts &amp; crafts</title><link>${link}</link><description>My post</description></item>`
    )
    .join('');
  const posts = parseUpdates(`<rss><channel>${feed}</channel></rss>`, 'https://og.test');
  expect(posts.map(post => post.url)).toEqual(['/updates/one/', '/updates/two/']);
  expect(posts[0].title).toBe('Arts & crafts');
});

it('remembers opening the preview per account until another post appears', async () => {
  const first = { title: 'Flowers', url: '/updates/flowers/', excerpt: 'New kit' };
  const second = { title: 'Books', url: '/updates/books/', excerpt: 'New pages' };
  const newest = { title: 'Pens', url: '/updates/pens/', excerpt: 'New supplies' };
  const preview = (userId: string, posts = [first, second]) => (
    <UpdatesPopover userId={userId} posts={posts} />
  );
  const { unmount } = render(preview('reader'));
  fireEvent.click(screen.getByRole('button', { name: /unread/i }));
  expect((await screen.findAllByRole('link')).map(link => link.getAttribute('href'))).toEqual([
    first.url,
    second.url,
  ]);
  expect(screen.queryByText(/unread/i)).not.toBeInTheDocument();
  unmount();
  const { rerender } = render(preview('reader'));
  expect(screen.queryByText(/unread/i)).not.toBeInTheDocument();
  rerender(preview('other'));
  expect(screen.getByText(/unread/i)).toBeInTheDocument();
  rerender(preview('reader', [second]));
  expect(screen.queryByText(/unread/i)).not.toBeInTheDocument();
  rerender(preview('reader', [newest, first]));
  expect(screen.getByText(/unread/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /unread/i }));
  fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
  rerender(preview('reader', [second]));
  expect(screen.queryByText(/unread/i)).not.toBeInTheDocument();
  for (const post of [first, second, newest]) {
    localStorage.removeItem('organized-glitter:latest-post:reader:' + post.url);
  }
});
