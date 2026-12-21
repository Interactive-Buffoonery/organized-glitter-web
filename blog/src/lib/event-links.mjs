import { youtubeVideoId } from './blocks.mjs';

export function publicLink(value) {
  if (!/^https:\/\/[^/\s]/i.test(value) || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    return !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function eventTags(value) {
  const tags = (value ?? '').split(/[, ]+/).filter(Boolean);
  return tags.every(tag => /^#[\p{L}\p{M}\p{N}_]{1,63}$/u.test(tag)) ? tags : null;
}

export function eventVideo(href) {
  const link = publicLink(href);
  if (!link) return null;
  const url = new URL(link);
  if (url.port) return null;
  const youtube = youtubeVideoId(url.href);
  if (youtube)
    return { platform: 'YouTube', id: youtube, href: 'https://www.youtube.com/watch?v=' + youtube };
  if (!['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(url.hostname)) return null;
  const match = /^\/(@[\w.]+)\/video\/(\d{15,22})\/?$/.exec(url.pathname);
  if (!match) return null;
  return {
    platform: 'TikTok',
    id: match[2],
    href: 'https://www.tiktok.com/' + match[1] + '/video/' + match[2],
  };
}

export function youtubeHandle(href) {
  const link = publicLink(href);
  if (!link) return null;
  const { hostname, port, pathname } = new URL(link);
  if (port || !['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(hostname)) return null;
  try {
    const handle = decodeURIComponent(pathname.split('/')[1]);
    return /^@[\p{L}\p{M}\p{N}_.-]+$/u.test(handle) ? handle : null;
  } catch {
    return null;
  }
}

export function tikTokShare(href) {
  const link = publicLink(href);
  if (!link) return false;
  const url = new URL(link);
  if (url.port) return false;
  return ['vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname)
    ? /^\/[\w-]+\/?$/.test(url.pathname)
    : ['www.tiktok.com', 'tiktok.com'].includes(url.hostname) &&
        /^\/t\/[\w-]+\/?$/.test(url.pathname);
}
