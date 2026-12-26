import { calendarSelection, crafts, eventGroups, siteDay } from '../blog/src/lib/events.mjs';
import { escapeText } from '../blog/src/lib/publication.mjs';

const dayName = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'long' });
const monthName = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});
const shortMonth = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' });
const shortDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'medium' });
const isoDay = date => date.toISOString().slice(0, 10);
export const icon = name =>
  `<svg aria-hidden="true" width="18" height="18"><use href="#event-${name}"/></svg>`;

function periodFrom(params) {
  const value = params.get('date');
  if (!/^[1-9]\d{3}-(0[1-9]|1[012])(-\d{2})?$/.test(value)) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && isoDay(date).startsWith(value) ? value : '';
}

const allYear = event => event.start?.endsWith('-01-01') && event.end.endsWith('-12-31');
const byDate = (a, b) => (a.start ?? a.when ?? 'z').localeCompare(b.start ?? b.when ?? 'z');

function markers(events) {
  const colors = new Map();
  for (const event of events.filter(item => item.start && !allYear(item)).sort(byDate)) {
    const taken = [...colors].filter(([other]) => other.end >= event.start).map(([, i]) => i);
    const order = [0, 1, 2, 3].map(i => (colors.size + i) % 4);
    // ponytail: four colors, so a fifth overlapping event shares one; add more to events.css
    colors.set(event, order.find(i => !taken.includes(i)) ?? order[0]);
  }
  return new Map([...colors].map(([event, i]) => [event, 'event-color-' + i]));
}

function path(craft, period) {
  const params = new URLSearchParams();
  if (craft) params.set('craft', craft);
  if (period) params.set('date', period);
  return '/events/' + (params.size ? '?' + escapeText(params.toString()) : '');
}

function calendar(events, craft, period, today, colors) {
  const month = (period || today).slice(0, 7);
  const first = new Date(month);
  const year = first.getUTCFullYear();
  const index = first.getUTCMonth();
  const at = day => new Date(Date.UTC(year, index, day));
  const last = new Date(Date.UTC(year, index + 1, 0));
  const shift = step => path(craft, isoDay(new Date(Date.UTC(year, index + step, 1))).slice(0, 7));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(
    label => `<span>${label}</span>`
  );
  for (let n = 1 - first.getUTCDay(); n <= last.getUTCDate() + 6 - last.getUTCDay(); n++) {
    const date = at(n);
    const day = isoDay(date);
    const outside = !day.startsWith(month);
    const matches = outside ? [] : calendarSelection(events, day);
    const bars = matches
      .slice(0, 3)
      .map(event => {
        const start = date.getUTCDay() === 0 || n === 1 || event.start === day;
        const end = date.getUTCDay() === 6 || n === last.getUTCDate() || event.end === day;
        return `<i aria-hidden="true" class="${colors.get(event)}${start ? ' begins' : ''}${end ? ' ends' : ''}"></i>`;
      })
      .join('');
    const count = matches.length;
    const more = count > 3 ? `<small>+${count - 3}</small>` : '';
    const label =
      dayName.format(date) + (outside ? '' : `, ${count} event${count === 1 ? '' : 's'}`);
    days.push(
      `<a rel="nofollow" href="${path(craft, day === period ? '' : day)}" aria-label="${label}"${outside ? ' class="outside"' : ''}${day === (period || today) ? ' aria-current="date"' : ''}>${bars}${more}<span>${date.getUTCDate()}</span></a>`
    );
  }
  return `<div class="event-month"><a rel="nofollow" aria-label="Previous month" href="${shift(-1)}">${icon('left')}</a>
 <h2>${monthName.format(first)}</h2><a rel="nofollow" aria-label="Next month" href="${shift(1)}">${icon('right')}</a></div>
 <div class="event-days">${days.join('')}</div>`;
}

export function eventPeriod(event) {
  if (!event.when) return 'Dates to be confirmed';
  return event.when.length === 4 ? event.when : monthName.format(new Date(event.when));
}

export function craftLabels(event) {
  return event.crafts
    .map(
      craft =>
        `<span class="event-craft">${icon(craft === crafts.coloring ? 'palette' : 'diamond')}${craft}</span>`
    )
    .join('');
}

function hostCredit({ name, channel }) {
  const label = escapeText(name);
  if (!channel || channel === name) return `<span>${label}</span>`;
  return `<span class="event-credit"><b>${label}</b> ${escapeText(channel)}</span>`;
}

function rows(events, colors) {
  return `<ul>${events
    .map(event => {
      const start = event.start && new Date(event.start);
      const range = start
        ? shortDate.formatRange(start, new Date(event.end)).replace(/\s*–\s*/, ' to ')
        : eventPeriod(event);
      return `<li><a class="${['event-row', colors.get(event)].filter(Boolean).join(' ')}" href="/events/${event.slug}/">
 <span class="event-start" aria-hidden="true">${start ? `${shortMonth.format(start)}<b>${event.start.slice(8)}</b>` : icon('calendar')}</span>
 <span class="event-copy"><span class="event-range">${range}</span>
 <strong>${escapeText(event.title)}</strong>
 ${event.hosts?.map(hostCredit).join('') ?? ''}
 <span class="event-crafts">${craftLabels(event)}</span></span>
 ${icon('right')}</a></li>`;
    })
    .join('')}</ul>`;
}

export function directory(events, params, submissions) {
  if (!events.length) {
    return `<h1>Events</h1>
      <div class="event-empty">
        <h2>No events on the calendar yet</h2>
        ${submissions ? '<a class="button-primary" href="/contact#submit-event">Submit an event</a>' : ''}
      </div>`;
  }
  const filter = params.get('craft');
  const selected = Object.hasOwn(crafts, filter) ? filter : '';
  const period = periodFrom(params);
  const date = new Date();
  const today = siteDay.format(date);
  const groups = eventGroups(events, crafts[selected], date);
  const colors = markers(events);
  const pending = groups.pending ?? [];
  const visible = [...groups.past, ...groups.now, ...groups.upcoming, ...pending].sort(byDate);
  const section = (title, items) =>
    items.length ? `<section><h2>${title}</h2>${rows(items, colors)}</section>` : '';
  const links = Object.entries({ '': 'All crafts', ...crafts }).map(
    ([key, label]) =>
      `<a href="${path(key, period)}"${selected === key ? ' aria-current="page"' : ''}>${label}</a>`
  );
  const header = `<div class="event-bar"><h1>Events</h1>
 ${submissions ? `<a href="/contact#submit-event">${icon('plus')}Submit an event</a>` : ''}</div>
 <nav aria-label="Filter by craft">${links.join('')}</nav>`;
  const dated = items => items.filter(event => !allYear(event));
  const grid = calendar(dated(visible), selected, period, today, colors);
  if (period) {
    const label = (period.length === 7 ? monthName : dayName).format(new Date(period));
    const items = calendarSelection(visible, period);
    return (
      header +
      grid +
      `<div class="event-bar"><h2>${label}</h2><a href="${path(selected, '')}">Back to today</a></div>` +
      (items.length ? '' : '<p>No events for these dates.</p>') +
      (dated(items).length ? rows(dated(items), colors) : '') +
      section('All year', items.filter(allYear))
    );
  }
  const upcoming = Object.groupBy(dated(groups.upcoming), event => event.start.slice(0, 7));
  const list =
    section('Happening now', dated(groups.now)) +
    section('All year', [...groups.now, ...groups.upcoming].filter(allYear)) +
    Object.entries(upcoming)
      .map(([month, items]) => section('Coming up in ' + monthName.format(new Date(month)), items))
      .join('') +
    section('Dates to be confirmed', pending) +
    (groups.past.length
      ? `<details><summary>Past events</summary>${rows(groups.past, colors)}</details>`
      : '');
  return header + grid + (list || '<p>No events for this craft.</p>');
}
