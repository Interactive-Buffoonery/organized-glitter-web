import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProjectCreateDTO } from '@/types/project';

const mocks = vi.hoisted(() => ({
  company: { findByName: vi.fn(), create: vi.fn() },
  artist: { findByName: vi.fn(), create: vi.fn() },
  saveProject: vi.fn(),
  isAuthenticated: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock('@/services/auth', () => ({
  isAuthenticated: mocks.isAuthenticated,
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock('@/services/pocketbase/companies.service', () => ({ CompaniesService: mocks.company }));
vi.mock('@/services/pocketbase/artists.service', () => ({ ArtistsService: mocks.artist }));
vi.mock('@/services/pocketbase/projects.service', () => ({
  projectsService: { create: mocks.saveProject, getAllForUser: vi.fn(async () => []) },
}));
vi.mock('@/services/pocketbase/tags.service', () => ({ TagService: {} }));
vi.mock('@/utils/error/rateLimit', () => ({
  queuedPbRequest: <T>(operation: () => Promise<T>) => operation(),
}));

import { useImportCreateProject } from '@/hooks/useImportCreateProject';
import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';

const project: ProjectCreateDTO = { title: 'Galaxy Cat', userId: 'user-1' };

// These isolated failures cover rejected lookup/create requests, which successful
// backend import fixtures cannot reproduce deterministically.
describe('CSV project relation resolution', () => {
  afterEach(clearTestSession);

  beforeEach(() => {
    vi.clearAllMocks();
    signInForTest('user-1');
    mocks.isAuthenticated.mockReturnValue(true);
    mocks.getCurrentUser.mockReturnValue({ id: 'user-1' });
  });

  it.each(['company', 'artist'] as const)(
    'fails before saving when %s lookup rejects',
    async field => {
      const failure = new Error('Service unavailable');
      mocks[field].findByName.mockRejectedValue(failure);
      const { result } = renderHook(() => useImportCreateProject());

      await act(async () => {
        await expect(
          result.current.createProject({ ...project, [field]: 'Requested name' })
        ).rejects.toMatchObject({
          message: expect.stringContaining(
            `Project "Galaxy Cat": could not resolve ${field} "Requested name"`
          ),
          cause: failure,
        });
      });
      expect(mocks.saveProject).not.toHaveBeenCalled();
      expect(mocks[field].create).not.toHaveBeenCalled();
      expect(result.current.loading).toBe(false);
    }
  );
});
