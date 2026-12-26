/**
 * Utility functions for resolving project form relationship fields for PocketBase operations.
 */

import { createLogger } from '@/utils/logger';
import { CompaniesService } from '@/services/pocketbase/companies.service';
import { ArtistsService } from '@/services/pocketbase/artists.service';
import { ProjectRelationLookupError } from './projectSaveError';

/**
 * Resolves company and artist names to their corresponding PocketBase IDs
 * @param companyName - Company name to resolve (can be empty)
 * @param artistName - Artist name to resolve (can be empty)
 * @param userId - Current user ID for filtering
 * @returns Promise with resolved IDs or null if not found
 * @throws ProjectRelationLookupError when a lookup fails, naming company if both fail
 */
export async function resolveCompanyAndArtistIds(
  companyName: string | undefined,
  artistName: string | undefined,
  userId: string
): Promise<{ companyId: string | null; artistId: string | null }> {
  const logger = createLogger('resolveCompanyAndArtistIds');

  const [company, artist] = await Promise.allSettled([
    companyName ? CompaniesService.findByName(companyName, userId) : null,
    artistName ? ArtistsService.findByName(artistName, userId) : null,
  ]);
  if (company.status === 'rejected') {
    throw new ProjectRelationLookupError('company', company.reason);
  }
  if (artist.status === 'rejected') {
    throw new ProjectRelationLookupError('artist', artist.reason);
  }

  const companyId = company.value?.id || null;
  const artistId = artist.value?.id || null;
  logger.debug('Resolved relation names to IDs', { companyName, companyId, artistName, artistId });

  return { companyId, artistId };
}
