/* eslint-disable react-refresh/only-export-components */

import React, { createContext, useContext, useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  allCompaniesOptions,
  artistsOptions,
  tagsOptions,
} from '@/hooks/queries/shared/queryOptionsFactory';
import { useAuth } from '@/hooks/useAuth';
import type { MetadataContextType } from './types';

const MetadataContext = createContext<MetadataContextType | undefined>(undefined);

export type { MetadataContextType } from './types';

interface MetadataProviderProps {
  children: React.ReactNode;
}

export const MetadataProvider = React.memo(({ children }: MetadataProviderProps) => {
  const { user } = useAuth();
  const userId = user?.id;

  const [companiesQuery, artistsQuery, tagsQuery] = useQueries({
    queries: [
      allCompaniesOptions(userId || ''),
      artistsOptions(userId || ''),
      tagsOptions(userId || ''),
    ],
  });

  // Memoize arrays to prevent recreation on every render
  const companies = useMemo(
    () => (Array.isArray(companiesQuery.data) ? companiesQuery.data : []),
    [companiesQuery.data]
  );

  const artists = useMemo(
    () => (Array.isArray(artistsQuery.data) ? artistsQuery.data : []),
    [artistsQuery.data]
  );

  const tags = useMemo(
    () => (Array.isArray(tagsQuery.data) ? tagsQuery.data : []),
    [tagsQuery.data]
  );

  // Memoize derived arrays to prevent infinite loops
  const companyNames = useMemo(
    () => companies.map(company => company.name).filter(Boolean),
    [companies]
  );

  const artistNames = useMemo(() => artists.map(artist => artist.name).filter(Boolean), [artists]);

  const isLoading = useMemo(() => {
    return {
      companies: companiesQuery.isLoading,
      artists: artistsQuery.isLoading,
      tags: tagsQuery.isLoading,
    };
  }, [companiesQuery.isLoading, artistsQuery.isLoading, tagsQuery.isLoading]);

  const error = useMemo(
    () => ({
      companies: companiesQuery.error,
      artists: artistsQuery.error,
      tags: tagsQuery.error,
    }),
    [companiesQuery.error, artistsQuery.error, tagsQuery.error]
  );

  const value: MetadataContextType = useMemo(
    () => ({
      companies,
      artists,
      tags,
      companyNames,
      artistNames,
      isLoading,
      error,
    }),
    [companies, artists, tags, companyNames, artistNames, isLoading, error]
  );

  return <MetadataContext.Provider value={value}>{children}</MetadataContext.Provider>;
});

MetadataProvider.displayName = 'MetadataProvider';

export const useMetadata = (): MetadataContextType => {
  const context = useContext(MetadataContext);
  if (!context) {
    throw new Error('useMetadata must be used within a MetadataProvider');
  }
  return context;
};
