import '@testing-library/jest-dom/vitest';
import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { MetadataProvider } from '@/contexts/MetadataContext';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import {
  captureSessionDrafts,
  clearSessionDrafts,
  recordCompletedSessionCreate,
} from '@/services/auth/sessionRecovery';
import { act, expect, it, renderWithProviders, screen, vi } from '@/test-utils';
import NewProject from '../NewProject';

it('stays on the new project form when a late creation finishes', async () => {
  const id = 'abc123def456ghi';
  const token = `header.${btoa(JSON.stringify({ id, exp: 4102444800 }))}.signature`;
  // Load the real form with an authenticated PocketBase account and empty metadata.
  vi.spyOn(pb.authStore, 'isValid', 'get').mockReturnValue(true);
  vi.spyOn(pb.authStore, 'token', 'get').mockReturnValue(token);
  vi.spyOn(pb.authStore, 'record', 'get').mockReturnValue({
    id,
    collectionId: '_pb_users_auth_',
    collectionName: 'users',
    verified: true,
  });
  vi.spyOn(pb, 'send').mockResolvedValue({
    page: 1,
    perPage: 100,
    totalItems: 0,
    totalPages: 0,
    items: [],
  });
  try {
    renderWithProviders(
      <AuthProvider>
        <MetadataProvider>
          <Routes>
            <Route path="/projects/new" element={<NewProject />} />
            <Route path="*" element={<p>Left the form</p>} />
          </Routes>
        </MetadataProvider>
      </AuthProvider>,
      { initialRoute: '/projects/new' }
    );
    await screen.findByRole('heading', { name: 'New project' });
    captureSessionDrafts(id, token);
    act(() => recordCompletedSessionCreate(token, 'projects', 'created-1'));
    expect(await screen.findByRole('link', { name: 'Open created project' })).toHaveAttribute(
      'href',
      '/projects/created-1'
    );
  } finally {
    clearSessionDrafts();
    vi.restoreAllMocks();
  }
});
