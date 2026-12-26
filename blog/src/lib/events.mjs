import { decode } from 'html-entities';
import { eventTags, eventVideo, publicLink } from './event-links.mjs';
import { editorialDate } from './dates.mjs';
import { fetchEventPages } from './wordpress.mjs';

export const crafts = { 'diamond-painting': 'Diamond painting', coloring: 'Coloring' };
export const siteDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const limits = new Map([
  ['Host', 160],
  ['Crafts', 40],
  ['When', 7],
  ['Start', 10],
  ['End', 10],
  ['Announcement', 2048],
  ['YouTube', 2048],
  ['TikTok', 2048],
  ['Summary', 600],
  ['Rules', 1200],
  ['Hashtag', 320],
  ['Instagram', 320],
  ['Link', 2048],
]);

const labels = new Map([...limits.keys()].map(label => [label.toLowerCase(), label]));

// Reasons reach the server log, so they never quote what an editor typed.
function parseEventFields(text) {
  const check = (valid, reason) => {
    if (!valid) throw new Error(reason);
  };
  check(!/[\u0000-\u0009\u000b-\u001f\uFEFF]/u.test(text), 'Hidden characters in the block');
  const fields = new Map();
  const links = [];
  const hosts = [];
  for (const [index, line] of text.split('\n').entries()) {
    if (!line.trim()) continue;
    const separator = line.indexOf(':');
    const at = 'Line ' + (index + 1);
    check(separator > 0, at + ' has no label');
    const name = labels.get(line.slice(0, separator).trim().toLowerCase());
    const value = line.slice(separator + 1).trim();
    check(name, at + ' has an unknown label');
    if (!value) continue;
    check(!fields.has(name), name + ' appears twice');
    check(value.length <= limits.get(name), name + ' is too long');
    if (name === 'Host') {
      const [host, channel, handle, extra] = value.split('|').map(part => part.trim());
      check(host && extra === undefined && hosts.length < 10, at + ' is not a valid Host');
      if (channel === undefined) hosts.push({ name: host });
      else {
        check(
          channel && handle && /^@[\p{L}\p{M}\p{N}_.-]+$/u.test(handle),
          at + ' needs a channel name and an @handle'
        );
        hosts.push({ name: host, channel, href: 'https://www.youtube.com/' + handle });
      }
    } else if (name === 'Link') {
      const href = publicLink(value);
      check(href && links.length < 10, at + ' is not a valid Link');
      links.push(href);
    } else fields.set(name, value);
  }
  const { Crafts, When, Start, End, Announcement, YouTube, TikTok, Summary, Hashtag, Instagram } =
    Object.fromEntries(fields);
  check(Crafts, 'Crafts is missing');
  check(Boolean(Start) === Boolean(End), 'Start and End must both be set');
  check(!When || !Start, 'When cannot be combined with Start and End');
  check(!When || /^[1-9]\d{3}(-(?:0[1-9]|1[0-2]))?$/.test(When), 'When is not a year or month');
  try {
    if (Start) {
      editorialDate(Start + 'T00:00:00');
      editorialDate(End + 'T00:00:00');
    }
  } catch {
    check(false, 'Start or End is not a real date');
  }
  check(!Start || Start <= End, 'End is before Start');
  const names = Crafts.split(',')
    .map(craft => craft.trim().toLowerCase())
    .filter(Boolean);
  const selected = [...new Set(names)].map(name =>
    Object.values(crafts).find(craft => craft.toLowerCase() === name)
  );
  check(selected.length && selected.every(Boolean), 'Crafts has an unknown craft');
  const instagram = eventTags(Instagram);
  const hashtags = eventTags(Hashtag);
  check(instagram, 'Instagram is not a list of hashtags');
  check(hashtags, 'Hashtag is not a list of hashtags');
  const announcement = Announcement && publicLink(Announcement);
  check(!Announcement || announcement, 'Announcement is not a valid link');
  check(!YouTube || eventVideo(YouTube)?.platform === 'YouTube', 'YouTube is not a video link');
  check(!TikTok || eventVideo(TikTok)?.platform === 'TikTok', 'TikTok is not a video link');

  const videos = new Map();
  const otherLinks = [];
  for (const href of [YouTube, TikTok, announcement, ...links]) {
    if (!href) continue;
    const video = eventVideo(href);
    if (video) videos.set(video.id, video);
    else if (href !== announcement) otherLinks.push(href);
  }
  check(
    announcement || links.length || videos.size || instagram.length || hashtags.length,
    'No link or hashtag to join with'
  );
  return {
    ...(hosts.length && { hosts }),
    ...(videos.size && { videos: [...videos.values()] }),
    crafts: selected,
    ...(Start && { start: Start, end: End }),
    ...(When && { when: When }),
    ...(announcement && { announcement }),
    ...(otherLinks.length && { links: otherLinks }),
    ...(instagram.length && { instagram }),
    ...(Summary && { summary: Summary }),
    ...(hashtags.length && { hashtags }),
  };
}

function eventFields(page) {
  if (['new', 'submit'].includes(page.slug)) throw new Error('Reserved address');
  const title = decode(page.title.rendered).trim();
  if (!title || title.length > 160) throw new Error('Title is missing or too long');
  const block = /^<pre class="wp-block-code"><code>([^<]+)<\/code><\/pre>$/.exec(
    page.content.rendered.trim()
  );
  if (!block) throw new Error('Page is not a single plain Code block');
  return { title, ...parseEventFields(decode(block[1])) };
}

// Listings refresh every 30 seconds, so each problem is logged once until it changes.
const reported = new Map();

export function normalizeEvent(page, parent) {
  if (
    page?.type !== 'page' ||
    page.status !== 'publish' ||
    page.parent !== parent ||
    page.content?.protected !== false ||
    page.password ||
    page.excerpt?.protected ||
    !Number.isSafeInteger(page.id) ||
    page.id <= 0 ||
    typeof page.slug !== 'string' ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(page.slug) ||
    typeof page.title?.rendered !== 'string' ||
    typeof page.content.rendered !== 'string'
  )
    return null;
  try {
    const event = { key: 'og-wp-' + page.id, slug: page.slug, ...eventFields(page) };
    reported.delete(page.id);
    return event;
  } catch ({ message }) {
    if (reported.get(page.id) !== message)
      console.warn('Event listing hidden:', { page: page.id, reason: message });
    reported.set(page.id, message);
    return null;
  }
}

export async function publishedEvents(api, parent, revision, signal) {
  const pages = await fetchEventPages(api, parent, revision, signal);
  const events = pages.map(page => normalizeEvent(page, parent)).filter(Boolean);
  for (const field of ['key', 'slug']) {
    if (new Set(events.map(event => event[field])).size !== events.length) {
      throw new Error('Duplicate event');
    }
  }
  return events;
}

export function eventGroups(events, craft, date = new Date()) {
  const today = siteDay.format(date);
  const groups = { now: [], upcoming: [], past: [] };
  for (const event of events) {
    if (craft && !event.crafts.includes(craft)) continue;
    if (!event.start) {
      if (event.when && event.when < today.slice(0, event.when.length)) groups.past.push(event);
      else (groups.pending ??= []).push(event);
    } else if (event.end < today) groups.past.push(event);
    else if (event.start > today) groups.upcoming.push(event);
    else groups.now.push(event);
  }
  groups.now.sort((a, b) => a.start.localeCompare(b.start));
  groups.upcoming.sort((a, b) => a.start.localeCompare(b.start));
  groups.pending?.sort((a, b) => (a.when ?? 'z').localeCompare(b.when ?? 'z'));
  groups.past.sort((a, b) => (b.end ?? b.when).localeCompare(a.end ?? a.when));
  return groups;
}

export function calendarSelection(events, period) {
  return events.filter(event => {
    if (!event.start) return event.when === period;
    return (
      event.start.slice(0, period.length) <= period && event.end.slice(0, period.length) >= period
    );
  });
}
