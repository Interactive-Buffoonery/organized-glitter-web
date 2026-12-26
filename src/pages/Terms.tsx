import { publicUrl } from '@/lib/publicUrl';
import MainLayout from '@/components/layout/MainLayout';
import { useAppReady } from '@/hooks/useAppReady';
import { usePageMetadata } from '@/hooks/usePageMetadata';
import { publicPageSocialMetadata } from '@/lib/publicPageSocialMetadata';
import { TermsOfService } from '@/components/legal/TermsOfService';

const title = 'Terms of service | Organized Glitter';
const description =
  'Review the Organized Glitter terms of service for account responsibilities, acceptable use, content ownership, and service availability.';
const canonicalUrl = publicUrl('/terms');
const PAGE_METADATA = {
  title,
  description,
  canonicalUrl,
  ...publicPageSocialMetadata(title, description, canonicalUrl),
};

const Terms = () => {
  useAppReady();
  usePageMetadata(PAGE_METADATA);

  return (
    <MainLayout currentPage="Terms">
      <TermsOfService />
    </MainLayout>
  );
};

export default Terms;
