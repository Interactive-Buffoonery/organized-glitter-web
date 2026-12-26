import { createServer } from 'node:http';
import { expect, it, vi } from 'vitest';
import { youtubeHandle } from '../blog/src/lib/event-links.mjs';
import { calendarSelection, eventGroups, normalizeEvent } from '../blog/src/lib/events.mjs';
import { createLiveBlog } from './live-blog.js';

const fields = `Host: Paper &amp; Pine
Crafts: Coloring, Diamond painting
Start: 2027-02-28
End: 2027-03-02
Announcement: https://example.org/craft
Summary: Choose a woodland scene.`;
const page = {
  id: 42,
  type: 'page',
  parent: 6,
  slug: 'winter-woods',
  status: 'publish',
  title: { rendered: 'Winter &#038; Woods' },
  content: {
    protected: false,
    rendered: `<pre class="wp-block-code"><code>${fields}</code></pre>`,
  },
  author: 27,
  meta: { private: 'editor only' },
};

it('keeps only public fields and the stable page key across an editorial correction', () => {
  const event = normalizeEvent(page, 6);
  expect(event).toStrictEqual({
    key: 'og-wp-42',
    slug: 'winter-woods',
    title: 'Winter & Woods',
    hosts: [{ name: 'Paper & Pine' }],
    crafts: ['Coloring', 'Diamond painting'],
    start: '2027-02-28',
    end: '2027-03-02',
    announcement: 'https://example.org/craft',
    summary: 'Choose a woodland scene.',
  });
  expect(normalizeEvent({ ...page, title: { rendered: 'New title' } }, 6).key).toBe('og-wp-42');
});

it('keeps each cohost with their channel, including a host without a link', () => {
  const rendered = page.content.rendered.replace(
    'Host: Paper &amp; Pine',
    'Host: Alex | Paper &amp; Pine | @paper.pine\nHost: Maple Club\nHost: Sam | Studio | @sam_studio'
  );
  expect(normalizeEvent({ ...page, content: { ...page.content, rendered } }, 6).hosts).toEqual([
    { name: 'Alex', channel: 'Paper & Pine', href: 'https://www.youtube.com/@paper.pine' },
    { name: 'Maple Club' },
    { name: 'Sam', channel: 'Studio', href: 'https://www.youtube.com/@sam_studio' },
  ]);
});

it.each([
  { status: 'draft' },
  { parent: 7 },
  { content: { ...page.content, protected: true } },
  { slug: 'submit' },
  {
    content: {
      ...page.content,
      rendered: page.content.rendered.replace('Paper &amp; Pine', 'Alex | Studio | @fake/redirect'),
    },
  },
  {
    content: {
      ...page.content,
      rendered: page.content.rendered.replace('Summary:', 'Link: javascript:alert(1)\nSummary:'),
    },
  },
  {
    content: {
      ...page.content,
      rendered: page.content.rendered.replace('Summary:', 'Instagram: #craft/extra\nSummary:'),
    },
  },
  { content: { ...page.content, rendered: page.content.rendered + '<form>Private</form>' } },
  {
    content: { ...page.content, rendered: page.content.rendered.replace('https:', 'javascript:') },
  },
])('excludes nonpublic or unsafe pages %j', change => {
  expect(normalizeEvent({ ...page, ...change }, 6)).toBeNull();
});

it.each([
  '2027-02-29',
  'February 28, 2027',
  '\uFEFF2027-02-28',
  '2027-02-28\rHost: Other',
  '2027-02-28T00:00:00-05:00',
  '2027-03-03',
])('rejects invalid or reversed calendar ranges starting %j', start => {
  const rendered = page.content.rendered.replace('2027-02-28', start);
  expect(normalizeEvent({ ...page, content: { protected: false, rendered } }, 6)).toBeNull();
});

it('filters both crafts and includes the last New York evening before moving a listing to past', () => {
  const event = normalizeEvent(page, 6);
  const later = { ...event, start: '2027-03-03', end: '2027-03-04' };
  const other = { ...event, crafts: ['Coloring'] };
  const events = [later, other, event];
  expect(eventGroups(events, 'Diamond painting', new Date('2027-03-03T04:59:59Z'))).toStrictEqual({
    now: [event],
    upcoming: [later],
    past: [],
  });
  expect(eventGroups(events, 'Diamond painting', new Date('2027-03-03T05:00:00Z'))).toStrictEqual({
    now: [later],
    upcoming: [],
    past: [event],
  });
});

it.each([
  ['https://youtu.be/TestVid_123?si=share', 'TestVid_123'],
  ['https://www.youtube.com/watch?feature=share&amp;v=TestVid_123', 'TestVid_123'],
  ['https://www.youtube.com/shorts/TestVid_123', 'TestVid_123'],
  ['https://youtube.com/live/TestVid_123?start=10', 'TestVid_123'],
  ['https://www.youtube-nocookie.com/embed/TestVid_123', 'TestVid_123'],
  ['https://www.youtube.com.example.org/watch?v=TestVid_123', undefined],
  ['https://youtu.be/TestVid_123/extra', undefined],
])('extracts only a YouTube video ID for an approved announcement at %s', (url, expected) => {
  const rendered = page.content.rendered.replace('https://example.org/craft', url);
  const event = normalizeEvent({ ...page, content: { ...page.content, rendered } }, 6);
  expect(event.videos?.[0].id).toBe(expected);
});

it('keeps the official announcement when the editor adds a separate video', () => {
  const rendered = page.content.rendered.replace(
    'Summary:',
    'YouTube: https://youtu.be/SecondVid_1\nSummary:'
  );
  expect(normalizeEvent({ ...page, content: { ...page.content, rendered } }, 6)).toMatchObject({
    announcement: 'https://example.org/craft',
    videos: [{ platform: 'YouTube', id: 'SecondVid_1' }],
  });
});

it('includes a cross-month event through leap day and excludes it in March', () => {
  const event = normalizeEvent(page, 6);
  const crossing = { ...event, start: '2028-01-31', end: '2028-02-29' };
  const next = { ...event, start: '2028-03-01', end: '2028-03-01' };
  const events = [next, crossing];
  expect(calendarSelection(events, '2028-02')).toEqual([crossing]);
  expect(calendarSelection(events, '2028-02-29')).toEqual([crossing]);
  expect(calendarSelection(events, '2028-03')).toEqual([next]);
});

it('accepts Instagram tags and multiple host links without a separate website', () => {
  const rendered = page.content.rendered.replace(
    'Announcement: https://example.org/craft',
    'Instagram: #WinterWoods, #Fête\nLink: https://vm.tiktok.com/Example/\nLink: https://example.org/group'
  );
  expect(normalizeEvent({ ...page, content: { ...page.content, rendered } }, 6)).toMatchObject({
    instagram: ['#WinterWoods', '#Fête'],
    links: ['https://vm.tiktok.com/Example/', 'https://example.org/group'],
  });
});

it('embeds each approved video once, including extra posts from the same platform', () => {
  const rendered = page.content.rendered.replace(
    'Announcement: https://example.org/craft',
    [
      'YouTube: https://youtu.be/TestVid_123',
      'TikTok: https://www.tiktok.com/@paper/video/7123456789012345678?share=1',
      'Link: https://www.tiktok.com/@paper/video/7123456789012345678',
      'Link: https://www.tiktok.com/@paper/video/7123456789012345679',
      'Link: https://www.tiktok.com.example.org/@paper/video/7123456789012345670',
    ].join('\n')
  );
  const event = normalizeEvent({ ...page, content: { ...page.content, rendered } }, 6);
  expect(event.videos).toMatchObject([
    { platform: 'YouTube', id: 'TestVid_123' },
    { platform: 'TikTok', id: '7123456789012345678' },
    { platform: 'TikTok', id: '7123456789012345679' },
  ]);
  expect(event.links).toEqual([
    'https://www.tiktok.com.example.org/@paper/video/7123456789012345670',
  ]);
});

it('lists an approved event for its known month without claiming individual days', () => {
  const rendered =
    '<pre class="wp-block-code"><code>Crafts: Coloring\nWhen: 2027-02\nLink: https://example.org/group</code></pre>';
  const event = normalizeEvent({ ...page, content: { protected: false, rendered } }, 6);
  expect(event).toMatchObject({ when: '2027-02', links: ['https://example.org/group'] });
  expect(calendarSelection([event], '2027-02')).toEqual([event]);
  expect(calendarSelection([event], '2027-02-01')).toEqual([]);
});

it('keeps undated events out of specific days and months', () => {
  const rendered =
    '<pre class="wp-block-code"><code>Crafts: Coloring\nHashtag: #Paper</code></pre>';
  const event = normalizeEvent({ ...page, content: { protected: false, rendered } }, 6);
  expect(event).toMatchObject({ hashtags: ['#Paper'] });
  expect(calendarSelection([event], '2027-02')).toEqual([]);
});

it('still lists an event whose block has harmless typos', () => {
  const rendered = page.content.rendered
    .replace('Crafts: Coloring, Diamond painting', 'crafts: coloring, Diamond Painting, Coloring,')
    .replace('Summary:', 'Hashtag: #WinterWoods, #Glitter,\n\nInstagram:\nsummary :');
  expect(normalizeEvent({ ...page, content: { ...page.content, rendered } }, 6)).toMatchObject({
    crafts: ['Coloring', 'Diamond painting'],
    hashtags: ['#WinterWoods', '#Glitter'],
    summary: 'Choose a woodland scene.',
  });
});

it.each([
  ['https://www.youtube.com/@Paper.Pine?si=share', '@Paper.Pine'],
  ['https://m.youtube.com/@paperpine/videos', '@paperpine'],
  ['https://youtube.com/@Bastel%C3%A4', '@Bastelä'],
  ['https://www.youtube.com/watch?v=TestVid_123', null],
  ['https://www.youtube.com.example.org/@paperpine', null],
])('reads the host handle from a submitted channel link %s', (url, handle) => {
  expect(youtubeHandle(url)).toBe(handle);
});

const listing = (id, slug, start, end, change) => ({
  ...page,
  id,
  slug,
  title: { rendered: slug },
  content: {
    protected: false,
    rendered: `<pre class="wp-block-code"><code>Crafts: Coloring\nStart: ${start}\nEnd: ${end}\nHashtag: #Paper</code></pre>`,
  },
  ...change,
});

async function site(children) {
  const root = { ...page, id: 6, slug: 'events', parent: 0 };
  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url, 'http://localhost');
    const items = !pathname.endsWith('/pages')
      ? []
      : searchParams.has('parent')
        ? children
        : [root];
    response.setHeader('X-WP-Total', items.length);
    response.setHeader('X-WP-TotalPages', items.length ? 1 : 0);
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(items));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const serve = createLiveBlog({
    site: 'https://site.example.test',
    api: `http://127.0.0.1:${server.address().port}/wp-json/wp/v2`,
    eventsParent: 6,
    pages: [],
    appSitemap: '<urlset></urlset>',
    views: { events: '__OG_BODY__' },
  });
  return {
    get: path => serve(new Request('https://site.example.test' + path)),
    close: () =>
      new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}

it('shows only published events in the calendar, at their own address and in the sitemap', async () => {
  const dates = ['2027-02-01', '2027-02-28'];
  const hidden = [
    listing(51, 'still-a-draft', ...dates, { status: 'draft' }),
    listing(52, 'other-parent', ...dates, { parent: 7 }),
    listing(53, 'with-password', ...dates, { content: { ...page.content, protected: true } }),
    listing(54, 'backwards-dates', '2027-02-28', '2027-02-01'),
  ];
  const { get, close } = await site([listing(50, 'open-event', ...dates), ...hidden]);
  try {
    const pages = await Promise.all(
      ['/events/?date=2027-02', '/sitemap.xml'].map(async path => (await get(path)).text())
    );
    for (const html of pages) {
      expect(html).toContain('/events/open-event/');
      for (const { slug } of hidden) expect(html).not.toContain(slug);
    }
    expect((await get('/events/open-event/')).status).toBe(200);
    for (const { slug } of hidden) expect((await get(`/events/${slug}/`)).status, slug).toBe(404);
  } finally {
    await close();
  }
});

it('keeps every event on a busy day findable', async () => {
  const { get, close } = await site([
    listing(60, 'whole-year', '2027-01-01', '2027-12-31'),
    listing(61, 'first', '2027-01-20', '2027-02-10'),
    listing(62, 'second', '2027-02-01', '2027-02-28'),
    listing(63, 'finished', '2027-02-02', '2027-02-03'),
    listing(64, 'third', '2027-02-05', '2027-02-12'),
    listing(65, 'fourth', '2027-02-10', '2027-02-10'),
  ]);
  try {
    const html = await (await get('/events/?date=2027-02-10')).text();
    expect(html).toMatch(
      /aria-label="February 10, 2027, 4 events"[^>]*>(<i [^>]*><\/i>){3}<small>\+1</
    );
    const [dated, yearly] = html.split('<h2>All year</h2>');
    const rows = [...dated.matchAll(/event-row (event-color-\d)" href="\/events\/([a-z]+)\//g)];
    expect(rows.map(row => row[2])).toEqual(['first', 'second', 'third', 'fourth']);
    expect(new Set(rows.map(row => row[1])).size).toBe(4);
    expect(yearly).toContain('/events/whole-year/');
  } finally {
    await close();
  }
});

it('keeps saved listings through a day-long WordPress outage', async () => {
  // Advance only wall time so real HTTP requests keep working.
  vi.useFakeTimers({ toFake: ['Date'] });
  const { get, close } = await site([listing(70, 'open-event', '2027-02-01', '2027-02-28')]);
  try {
    expect((await get('/events/open-event/')).status).toBe(200);
    await close();
    vi.setSystemTime(Date.now() + 23 * 3_600_000);
    const saved = await get('/events/open-event/');
    expect(saved.status).toBe(200);
    expect(await saved.text()).toContain('Showing saved listings');
    vi.setSystemTime(Date.now() + 3_600_000);
    expect((await get('/events/open-event/')).status).toBe(503);
  } finally {
    vi.useRealTimers();
    await close();
  }
});
