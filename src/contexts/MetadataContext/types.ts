import type { Tag } from '@/types/tag';
import type { CompanyListItem } from '@/services/pocketbase/companies.service';
import type { ArtistListItem } from '@/services/pocketbase/artists.service';

interface MetadataLoadingStates {
  companies: boolean;
  artists: boolean;
  tags: boolean;
}

interface MetadataErrorStates {
  companies: Error | null;
  artists: Error | null;
  tags: Error | null;
}

export interface MetadataContextType {
  /** Companies list (id + name only) */
  companies: CompanyListItem[];
  /** Artists list (id + name only) */
  artists: ArtistListItem[];
  tags: Tag[];
  companyNames: string[];
  artistNames: string[];
  isLoading: MetadataLoadingStates;
  error: MetadataErrorStates;
}
