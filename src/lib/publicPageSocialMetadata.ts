import { publicUrl } from '@/lib/publicUrl';

const SOCIAL_IMAGE_URL = publicUrl('/images/social-preview-2026-12-16.jpg');
const SOCIAL_IMAGE_ALT =
  'Track your coloring books and diamond art with Organized Glitter. The diamond art library on desktop and a coloring book on a phone.';

export function publicPageSocialMetadata(title: string, description: string, url: string) {
  return {
    openGraph: {
      title,
      description,
      type: 'website',
      url,
      image: SOCIAL_IMAGE_URL,
      imageAlt: SOCIAL_IMAGE_ALT,
      siteName: 'Organized Glitter',
      locale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      image: SOCIAL_IMAGE_URL,
      imageAlt: SOCIAL_IMAGE_ALT,
    },
  };
}
