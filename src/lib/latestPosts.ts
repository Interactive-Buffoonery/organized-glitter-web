export interface PostPreview {
  title: string;
  url: string;
  excerpt: string;
  image?: string;
}

const refreshPost = '/updates/i-moved-things-around-a-bit/';

function previewText(url: string, description: string) {
  // WordPress still supplies an automatic excerpt for the refresh announcement.
  if (url === refreshPost && description.startsWith('aka…')) {
    return "There's been a full site refresh, and more is coming! Check out the updated Library tab, the refreshed Notes page, and more.";
  }
  if (description.length <= 160) return description;
  const short = description.slice(0, 160);
  const sentence = short.match(/^.{40,}?[.!?](?=\s|$)/u);
  return sentence?.[0] ?? short.replace(/\s+\S*$/, '') + '…';
}

export function parseUpdates(xml: string, origin: string): PostPreview[] {
  const feed = new DOMParser().parseFromString(xml, 'application/xml');
  const posts: PostPreview[] = [];
  const site = feed.querySelector('channel > link')?.textContent?.trim() || origin;
  for (const item of feed.querySelectorAll('rss > channel > item')) {
    const title = item.querySelector('title')?.textContent?.trim();
    const href = item.querySelector('link')?.textContent?.trim();
    if (!title || !href) continue;
    let link;
    try {
      link = new URL(href, site);
      if (link.origin !== new URL(site).origin) continue;
    } catch {
      continue;
    }
    if (!/^\/updates\/[a-z0-9][a-z0-9._~-]*\/$/.test(link.pathname)) continue;
    const url = link.pathname;
    const description = item.querySelector('description')?.textContent?.trim() ?? '';
    const image = item
      .getElementsByTagNameNS('http://search.yahoo.com/mrss/', 'thumbnail')[0]
      ?.getAttribute('url');
    posts.push({
      title,
      url,
      excerpt: previewText(url, description),
      image: image?.startsWith('https://') ? image : undefined,
    });
    if (posts.length === 2) break;
  }
  return posts;
}

export async function latestPosts() {
  if (import.meta.env.OG_BLOG_ENABLED !== 'true') return [];
  const response = await fetch('/updates/rss.xml', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Updates feed unavailable');
  return parseUpdates(await response.text(), window.location.origin);
}

// The static landing and the in-app Home route share the same markup.
export async function showLatestPost(section: HTMLElement) {
  const [post] = await latestPosts().catch(() => []);
  if (!post) return;
  const link = section.querySelector('a')!;
  link.href = post.url;
  link.querySelector('h2')!.textContent = post.title;
  link.querySelector('p')!.textContent = post.excerpt;
  const image = link.querySelector('img')!;
  if (post.image) {
    image.onerror = () => {
      image.hidden = true;
      link.removeAttribute('data-image');
    };
    image.src = post.image;
    image.hidden = false;
    link.setAttribute('data-image', '');
  }
  section.hidden = false;
}
