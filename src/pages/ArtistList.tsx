import { notify } from '@/lib/notifications';

import { useEffect } from 'react';
import { ManageListsLayout } from '@/components/manage-lists/ManageListsLayout';

import { useArtists } from '@/hooks/queries/useArtists';
import ArtistPageHeader from '@/components/artist/ArtistPageHeader';
import ArtistTable from '@/components/artist/ArtistTable';
import { createLogger } from '@/utils/logger';
import { useAppReady } from '@/hooks/useAppReady';

const logger = createLogger('ArtistList');
const ArtistList = () => {
  const { data: artists = [], isLoading: loading, error } = useArtists();
  useAppReady();

  useEffect(() => {
    if (error) {
      logger.error('Artists loading error:', error);
      notify({
        kind: 'error',
        title: 'Artists unavailable',
        description: 'Could not load artists',
      });
    }
  }, [error]);

  return (
    <ManageListsLayout>
      <ArtistPageHeader artists={artists} />
      <div className="mt-6">
        <ArtistTable artists={artists} loading={loading} />
      </div>
    </ManageListsLayout>
  );
};

export default ArtistList;
