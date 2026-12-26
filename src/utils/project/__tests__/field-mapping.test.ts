import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveCompanyAndArtistIds } from '../field-mapping';

const lookups = vi.hoisted(() => ({ companies: vi.fn(), artists: vi.fn() }));

// Network boundary: controls when each lookup answers.
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: { token: '', record: null, isValid: false, onChange: () => {} },
    collection: (name: 'companies' | 'artists') => ({ getFirstListItem: lookups[name] }),
    filter: (expression: string) => expression,
  },
}));

const failAfter = (turns: number) => async () => {
  for (let i = 0; i < turns; i++) await Promise.resolve();
  throw new Error('lookup failed');
};

describe('resolveCompanyAndArtistIds', () => {
  beforeEach(() => {
    lookups.companies.mockReset().mockResolvedValue({ id: 'company-1', name: 'Studio' });
    lookups.artists.mockReset().mockResolvedValue({ id: 'artist-1', name: 'Painter' });
  });

  it('asks for the artist without waiting for the company', async () => {
    let answerCompany = (_record: { id: string; name: string }) => {};
    lookups.companies.mockReturnValue(new Promise(resolve => (answerCompany = resolve)));

    const resolved = resolveCompanyAndArtistIds('Studio', 'Painter', 'user-1');
    expect(lookups.artists).toHaveBeenCalledTimes(1);

    answerCompany({ id: 'company-1', name: 'Studio' });
    await expect(resolved).resolves.toStrictEqual({ companyId: 'company-1', artistId: 'artist-1' });
  });

  it.each([
    { failing: 'only the artist', company: null, artist: 0, field: 'artist' },
    { failing: 'both, artist first', company: 20, artist: 0, field: 'company' },
  ])('names the $field when $failing fails', async ({ company, artist, field }) => {
    if (company !== null) lookups.companies.mockImplementation(failAfter(company));
    lookups.artists.mockImplementation(failAfter(artist));

    await expect(resolveCompanyAndArtistIds('Studio', 'Painter', 'user-1')).rejects.toMatchObject({
      name: 'ProjectRelationLookupError',
      relation: field,
    });
  });
});
