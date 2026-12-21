import { formatEditorialDate } from '../blog/src/lib/dates.mjs';
import { eventVideo } from '../blog/src/lib/event-links.mjs';
import { crafts, publishedEvents } from '../blog/src/lib/events.mjs';
import { escapeText } from '../blog/src/lib/publication.mjs';
import { craftLabels, directory, eventPeriod, icon } from './event-directory.js';
import { players, videoHeaders } from './video-headers.js';
import { publication } from './publication-cache.js';

function dates(event) {
  if (!event.start) return eventPeriod(event);
  const time = day => `<time datetime="${day}">${formatEditorialDate(day)}</time>`;
  return event.start === event.end
    ? time(event.start)
    : `${time(event.start)} to ${time(event.end)}`;
}

function description(event) {
  if (!event) return 'Dates and links for diamond painting and coloring events.';
  const period = event.start
    ? [
        formatEditorialDate(event.start),
        ...(event.end === event.start ? [] : [formatEditorialDate(event.end)]),
      ].join(' to ')
    : event.when && eventPeriod(event);
  return [
    event.title,
    event.crafts
      .filter(craft => !event.title.toLowerCase().includes(craft.toLowerCase()))
      .join(' and '),
    period && !event.title.includes(period) && period,
    event.summary,
  ]
    .filter(Boolean)
    .join('. ');
}

function breadcrumbs(event, site) {
  const items = [
    { name: 'Events', item: new URL('/events/', site).href },
    { name: event.title, item: new URL('/events/' + event.slug + '/', site).href },
  ];
  const data = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      ...item,
    })),
  }).replaceAll('<', '\\u003c');
  return `<script type="application/ld+json">${data}</script>`;
}

const linkLabels = [
  [/^([\w-]+\.)*tiktok\.com\//, 'TikTok'],
  [/^([\w-]+\.)*instagram\.com\//, 'Instagram'],
  [/^(([\w-]+\.)*facebook\.com|fb\.me)\//, 'Facebook'],
  [/^discord\.(gg|com)\//, 'Discord'],
  [/^(forms\.gle|docs\.google\.com\/forms)\//, 'Sign-up form'],
  [/^docs\.google\.com\/spreadsheets\//, 'Google Sheets'],
];

function participation(event) {
  const announcement = event.announcement && eventVideo(event.announcement);
  const videos = (event.videos ?? []).map(({ platform, href }) => {
    const title =
      announcement?.href === href && event.videos.length > 1
        ? 'Watch announcement on '
        : 'Watch on ';
    return `<a rel="noreferrer" href="${escapeText(href)}">${title}${platform} ↗</a>`;
  });
  const links = (event.links ?? []).map(href => {
    const { hostname, pathname } = new URL(href);
    const host = hostname.replace(/^www\./, '');
    const label = linkLabels.find(([match]) => match.test(host + pathname))?.[1] ?? host;
    return `<a rel="noreferrer" href="${escapeText(href)}">${escapeText(label)} ↗</a>`;
  });
  const instagram = (event.instagram ?? []).map(
    tag =>
      `<a rel="noreferrer" href="https://www.instagram.com/explore/tags/${encodeURIComponent(tag.slice(1))}/">${escapeText(tag)} on Instagram ↗</a>`
  );
  const items = [...videos, ...instagram, ...links];
  if (event.announcement && !announcement)
    items.unshift(
      `<a rel="noreferrer" href="${escapeText(event.announcement)}">Official announcement ↗</a>`
    );
  return items.length
    ? `<h2>Where to join</h2><ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`
    : '';
}

function hostList(hosts) {
  if (!hosts?.length) return '';
  const rows = hosts.map(({ name, channel, href }) => {
    const title = `<strong>${escapeText(name)}</strong>`;
    if (!href) return `<li><span class="event-host">${title}</span></li>`;
    return `<li><a class="event-host" aria-label="${escapeText(name)}, ${escapeText(channel)} on YouTube" rel="noreferrer" href="${escapeText(href)}">
      ${icon('youtube')}<span>${title}<span>${escapeText(channel)}</span></span>
      ${icon('external')}</a></li>`;
  });
  return `<h2>Hosted by</h2><ul class="event-hosts">${rows.join('')}</ul>`;
}

function detail(event) {
  return `<a class="back-link" href="/events/">← All events</a>
    <article>
      <p class="event-date">${dates(event)}</p>
      <h1>${escapeText(event.title)}</h1>
      <p class="event-crafts">${craftLabels(event)}</p>
      ${event.summary ? `<p>${escapeText(event.summary)}</p>` : ''}
      ${hostList(event.hosts)}
      ${event.hashtags ? `<p><strong>${escapeText(event.hashtags.join(' '))}</strong></p>` : ''}
      ${participation(event)}
      ${(event.videos ?? [])
        .map(
          ({ platform, id }) =>
            `<iframe class="event-video" data-platform="${platform}" src="${players[platform]}${id}"
        title="${platform} video for ${escapeText(event.title)}" loading="lazy" allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"></iframe>`
        )
        .join('')}
    </article>`;
}

/**
 * @returns {{ handle: (request: Request) => Promise<Response>, sitemapPaths: () => Promise<string[]> }}
 */
export function createLiveEvents(config, securityHeaders) {
  const day = 86_400_000;
  const read = publication(
    (revision, signal) => publishedEvents(config.api, config.eventsParent, revision, signal),
    day
  );
  async function sitemapPaths() {
    const result = await read(true);
    return ['/events/', ...(result?.value ?? []).map(event => '/events/' + event.slug + '/')];
  }
  async function handle(request) {
    const { pathname, search, searchParams } = new URL(request.url);
    const respond = (body, status, headers = {}) =>
      new Response(request.method === 'HEAD' ? null : body, {
        status,
        headers: {
          ...securityHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          ...headers,
        },
      });
    const page = (title, body, status = 200, event) => {
      const fields = {
        TITLE: escapeText(title),
        DESCRIPTION: escapeText(description(event)),
        BREADCRUMBS: event ? breadcrumbs(event, config.site) : '',
        PATH: event ? event.slug + '/' : '',
        KEY: event?.key ?? '',
        BODY: body,
      };
      const view =
        event && config.contact && config.eventSuggestions
          ? config.views.event
          : config.views.events;
      return respond(
        view.replace(/__OG_([A-Z]+)__/g, (_, key) => fields[key]),
        status,
        status === 503
          ? { 'Retry-After': '5' }
          : event?.videos
            ? videoHeaders(
                securityHeaders,
                event.videos.map(video => video.platform)
              )
            : {}
      );
    };
    const missing = () =>
      page('Event not found', '<h1>Event not found</h1><a href="/events/">All events</a>', 404);
    if (!['GET', 'HEAD'].includes(request.method))
      return respond(null, 405, { Allow: 'GET, HEAD' });
    const route = /^\/events(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/?$/.exec(pathname);
    if (!route || ['new', 'submit'].includes(route[1])) return missing();
    if (!pathname.endsWith('/')) return respond(null, 308, { Location: pathname + '/' + search });
    const result = await read(true);
    const filter = searchParams.get('craft');
    const query = !route[1] && Object.hasOwn(crafts, filter) ? '?craft=' + filter : '';
    const retry = `<a href="${pathname}${query}">Try again</a>`;
    if (!result)
      return page(
        'Events',
        `<h1>Events</h1><p>Events are temporarily unavailable. ${retry}</p>`,
        503
      );
    const warning = result.stale
      ? `<p role="status">Showing saved listings while WordPress is unavailable. ${retry}</p>`
      : '';
    if (route[1]) {
      const event = result.value.find(item => item.slug === route[1]);
      return event ? page(event.title, warning + detail(event), 200, event) : missing();
    }
    return page(
      'Diamond painting and coloring events',
      warning + directory(result.value, searchParams, config.eventSuggestions)
    );
  }
  return { handle, sitemapPaths };
}
