import { decode } from 'html-entities';

const color = [
  /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i,
  /^transparent$/,
  /^rgba?\([\d., %]+\)$/,
];
const length = [/^\d{1,4}(?:\.\d+)?(?:px|rem|em|%)$/, /^auto$/, /^0$/];

export const blockStyles = {
  '*': {
    color,
    'background-color': color,
    'text-align': [/^(left|center|right|justify)$/],
    'font-size': [/^(?:[1-9]\d?|1\d\d)px$/, /^\d(?:\.\d+)?(?:em|rem)$/],
    border: [/^\d{1,2}px (?:solid|dashed|dotted|double) #[\da-f]{3,8}$/i],
    'border-radius': length,
    'border-color': color,
    'border-width': length,
    'border-style': [/^(solid|dashed|dotted|double|none)$/],
  },
  img: {
    width: length,
    height: length,
    'object-fit': [/^(cover|contain)$/],
    'aspect-ratio': [/^\d+(?:\s*\/\s*\d+)?$/],
  },
  div: { height: length, 'flex-basis': length },
};

export const blockClasses = {
  '*': [
    /^has-text-align-(left|center|right)$/,
    /^has-(small|medium|large|x-large|xx-large|display|headline|title|body|label)-font-size$/,
    /^has-(primary|accent|text|background|white|black|muted-text|paper|link)-(background-)?color$/,
  ],
  figure: [
    'aligncenter',
    'alignleft',
    'alignright',
    'wp-block-gallery',
    'is-cropped',
    'is-style-rounded',
    /^columns-[1-8]$/,
  ],
  div: [
    'wp-block-buttons',
    'wp-block-button',
    'is-style-outline',
    'wp-block-group',
    'wp-block-columns',
    'wp-block-column',
    'wp-block-spacer',
    /^is-content-justification-(left|center|right|space-between)$/,
  ],
  a: ['wp-block-button__link'],
  hr: ['is-style-dots', 'is-style-wide'],
};

export function youtubeVideoId(source) {
  let url;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'youtu.be') return /^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
  if (host === 'youtube-nocookie.com')
    return /^\/embed\/([\w-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
  if (host !== 'youtube.com' && host !== 'm.youtube.com') return null;
  if (url.pathname === '/watch') {
    const id = url.searchParams.get('v');
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }
  return /^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
}

export function youtubeFrame(_name, { src, title }) {
  const id = /^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?:[?#].*)?$/.exec(
    src
  )?.[1];
  if (!id) return { tagName: 'iframe', attribs: {} };
  return {
    tagName: 'iframe',
    attribs: {
      src: 'https://www.youtube-nocookie.com/embed/' + id,
      title: title || 'YouTube video',
      loading: 'lazy',
      allowfullscreen: '',
      referrerpolicy: 'strict-origin-when-cross-origin',
    },
  };
}

// The editor saves a URL in the embed wrapper. Published posts usually contain an iframe.
export function expandYouTubeBlocks(html) {
  return html.replace(
    /(<div class="wp-block-embed__wrapper">)\s*(https:\/\/(?:youtu\.be\/|(?:www\.)?youtube\.com\/(?:watch\?|shorts\/))[^\s<>]+)\s*(<\/div>)/gi,
    (block, open, source, close) => {
      const id = youtubeVideoId(decode(source));
      if (!id) return block;
      return open + '<iframe src="https://www.youtube.com/embed/' + id + '"></iframe>' + close;
    }
  );
}
