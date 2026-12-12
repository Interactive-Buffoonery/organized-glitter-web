import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { queryKeys } from '../queryKeys';
import { useProjects } from '../useProjects';

it('shows renamed companies and artists on a cached page without fetching projects again', () => {
  const client = new QueryClient();
  client.setQueryDefaults(queryKeys.projects.lists(), {
    initialData: {
      projects: [
        {
          id: 'kit',
          companyId: 'company',
          artistId: 'artist',
        },
      ],
      totalItems: 1,
      totalPages: 1,
      totalItemsIsEstimate: false,
    },
  });

  const { result, rerender } = renderHook(
    ({ company, artist }) =>
      useProjects(
        {
          userId: 'owner',
          filters: {},
          sortField: 'last_updated',
          sortDirection: 'desc',
          currentPage: 1,
          pageSize: 20,
        },
        company ? [{ id: 'company', name: company, website_url: '' }] : [],
        artist ? [{ id: 'artist', name: artist }] : []
      ),
    {
      initialProps: { company: '', artist: '' },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );

  expect(result.current.data?.projects[0]?.company).toBeUndefined();
  rerender({ company: 'Old studio', artist: 'Old name' });
  expect(result.current.data?.projects[0]).toMatchObject({
    company: 'Old studio',
    artist: 'Old name',
  });
  rerender({ company: 'New studio', artist: 'New name' });

  expect(result.current.data?.projects[0]).toMatchObject({
    company: 'New studio',
    artist: 'New name',
  });
  expect(client.getQueryCache().getAll()).toHaveLength(1);
  expect(client.isFetching()).toBe(0);
  client.clear();
});
