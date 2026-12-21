import { eventTags, eventVideo, publicLink, tikTokShare, youtubeHandle } from './event-links.mjs';

function invalid(form: HTMLFormElement, name: string, message: string) {
  const input = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
  input.setCustomValidity(message);
  form.addEventListener('input', () => input.setCustomValidity(''), { once: true });
  input.reportValidity();
  return null;
}

export function eventUpdate(form: HTMLFormElement, values: FormData, key: string) {
  const changes = String(values.get('changes') ?? '').trim();
  const source = String(values.get('source') ?? '').trim();
  if (!changes) return invalid(form, 'changes', 'Please describe what changed.');
  if (source && !publicLink(source))
    return invalid(form, 'source', 'Enter a public link starting with https://');
  const title = document.querySelector('.event-directory h1')!.textContent.trim();
  const message = [
    'Event update: ' + title,
    key + ' ' + location.origin + location.pathname,
    '',
    changes,
    ...(source ? ['Source: ' + source] : []),
  ].join('\n');
  if (message.length > 5000) return invalid(form, 'changes', 'Please shorten the update or link.');
  return {
    name: values.get('name'),
    email: values.get('email'),
    website: values.get('website'),
    message,
  };
}

export function eventSubmission(form: HTMLFormElement, values: FormData) {
  const field = (name: string) =>
    String(values.get(name) ?? '')
      .trim()
      .replace(/\s+/g, ' ');
  if (!field('Title')) return invalid(form, 'Title', 'Please fill out this field.');
  if (field('End') && !field('Start'))
    return invalid(form, 'Start', 'Add a start date or leave both dates blank.');
  if (field('End') && field('End') < field('Start'))
    return invalid(form, 'End', 'Choose an end date on or after the start date.');
  const handle = youtubeHandle(field('Channel'));
  if (field('Channel') && !handle)
    return invalid(form, 'Channel', 'Paste a YouTube channel link that includes its @name.');
  if (handle && !field('Host')) return invalid(form, 'Host', 'Add the host for this channel.');
  const ways = ['Announcement', 'Instagram', 'YouTube', 'TikTok', 'Link', 'Hashtag'];
  if (!ways.some(field))
    return invalid(
      form,
      'Announcement',
      'Please add at least one link or hashtag in this section.'
    );
  for (const name of ['Instagram', 'Hashtag']) {
    if (!eventTags(field(name)))
      return invalid(
        form,
        name,
        'Start each hashtag with # and separate tags with spaces or commas.'
      );
  }
  for (const name of ['Announcement', 'Link']) {
    if (field(name) && !publicLink(field(name)))
      return invalid(form, name, 'Enter a public link starting with https://');
  }
  const short = tikTokShare(field('TikTok'));
  for (const platform of ['YouTube', 'TikTok']) {
    if (platform === 'TikTok' && short) continue;
    if (field(platform) && eventVideo(field(platform))?.platform !== platform)
      return invalid(form, platform, 'Paste a link to a ' + platform + ' video.');
  }
  const lines = ['Host', 'Crafts', 'Start', 'End', 'Summary', ...ways]
    .filter(name => field(name) || (name === 'End' && field('Start')))
    .map(name => {
      const label = name === 'TikTok' && short ? 'Link' : name;
      const channel = name === 'Host' && handle ? ' | ' + handle + ' | ' + handle : '';
      return label + ': ' + (field(name) || field('Start')) + channel;
    });
  const message = 'Event submission: ' + field('Title') + '\n\n' + lines.join('\n');
  if (message.length > 5000)
    return invalid(
      form,
      'Summary',
      'Please shorten the details or links by ' + (message.length - 5000) + ' characters.'
    );
  return {
    name: values.get('name'),
    email: values.get('email'),
    website: values.get('website'),
    message,
  };
}
