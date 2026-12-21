export const players = {
  YouTube: 'https://www.youtube-nocookie.com/embed/',
  TikTok: 'https://www.tiktok.com/player/v1/',
};

export function videoHeaders(headers, platforms = ['YouTube']) {
  const policy = headers['Content-Security-Policy'];
  if (!policy) return headers;
  const sources = [...new Set(platforms)].map(platform => players[platform]).join(' ');
  return {
    ...headers,
    'Content-Security-Policy': policy.replace(/(^|;\s*)frame-src /, '$1frame-src ' + sources + ' '),
  };
}
