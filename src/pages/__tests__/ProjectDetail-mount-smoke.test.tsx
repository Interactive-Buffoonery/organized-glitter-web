import '@testing-library/jest-dom/vitest';
import { render } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockProject, createTestQueryClient, screen } from '@/test-utils';
import ProjectDetail from '../ProjectDetail';

const { notifyMock, captureMock, projectQueryState, progressNotesState } = vi.hoisted(() => ({
  notifyMock: vi.fn(),
  captureMock: vi.fn(),
  projectQueryState: { available: true, error: null as { status: number } | null },
  progressNotesState: { isLoading: false, error: null as Error | null },
}));

const project = createMockProject({
  id: 'project-123',
  userId: 'user-123',
  status: 'progress',
  tagNames: [],
});

vi.mock('@/components/layout/MainLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="main-layout">{children}</div>
  ),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-123' },
    isAuthenticated: true,
    initialCheckComplete: true,
    isLoading: false,
  }),
}));

vi.mock('@/hooks/queries/useProjectDetailQuery', () => ({
  useProjectDetailQuery: () => ({
    data: projectQueryState.available ? project : undefined,
    isLoading: false,
    isError: false,
    error: projectQueryState.error,
  }),
}));

vi.mock('@/hooks/mutations/useUpdateProjectStatus', () => ({
  useUpdateProjectStatus: () => ({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    mutate: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('@/hooks/queries/useProgressNotes', () => ({
  useProgressNotesQuery: () => ({
    data: [],
    isLoading: progressNotesState.isLoading,
    isError: Boolean(progressNotesState.error),
    error: progressNotesState.error,
  }),
}));

vi.mock('@/contexts/MetadataContext', () => ({
  useMetadata: () => ({
    companyNames: ['Existing Co'],
    artistNames: ['Existing Artist'],
    companies: [{ id: 'co-1', name: 'Existing Co' }],
    artists: [{ id: 'ar-1', name: 'Existing Artist' }],
    tags: [],
    isLoading: { companies: false, artists: false, tags: false },
    error: null,
  }),
}));

vi.mock('@/lib/notifications', () => ({
  notify: notifyMock,
  notifySuccess: notifyMock,
  notifyWarning: notifyMock,
  notifyError: notifyMock,
  notifyInfo: notifyMock,
}));

vi.mock('@posthog/react', () => ({
  usePostHog: () => ({ capture: captureMock }),
}));

function renderDetail(state?: unknown) {
  const router = createMemoryRouter([{ path: '/projects/:id', element: <ProjectDetail /> }], {
    initialEntries: [{ pathname: '/projects/project-123', state }],
  });
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  projectQueryState.available = true;
  projectQueryState.error = null;
  progressNotesState.isLoading = false;
  progressNotesState.error = null;
});

describe('ProjectDetail behavior', () => {
  it('identifies a saved kit status without sending project details', async () => {
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Kit status: In progress' }));
    await user.click(screen.getByRole('button', { name: 'On hold' }));
    expect(notifyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Status updated',
        description: 'Kit status changed to On hold',
      })
    );
    expect(captureMock).toHaveBeenCalledWith('project_status_changed', {
      new_status: 'onhold',
      surface: 'project_detail',
    });
  });

  it.each(['loading', 'error'] as const)(
    'scrolls to the progress section when notes are %s',
    async state => {
      progressNotesState.isLoading = state === 'loading';
      progressNotesState.error = state === 'error' ? new Error('Unavailable') : null;
      const user = userEvent.setup();
      renderDetail();
      const heading = await screen.findByRole('heading', { name: /^Progress, \d+ entr(y|ies)$/ });
      const region = heading.closest('section')!.parentElement!;
      const scroll = vi.fn();
      region.scrollIntoView = scroll;
      expect(
        screen.queryByRole('textbox', { name: 'Add a progress note' })
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Log progress' }));
      expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
    }
  );

  it('moves keyboard focus from Log progress to the inline composer', async () => {
    const user = userEvent.setup();
    const scroll = vi.fn();
    renderDetail();
    const composer = await screen.findByRole('textbox', { name: 'Add a progress note' });
    composer.scrollIntoView = scroll;
    const shortcut = screen.getByRole('button', { name: 'Log progress' });
    shortcut.focus();
    await user.keyboard('{Enter}');
    expect(composer).toHaveFocus();
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
  });

  it.each([
    { connection: 'the device is offline', online: false, error: null },
    { connection: 'the server cannot be reached', online: true, error: { status: 0 } },
  ])('keeps loading instead of reporting a missing kit when $connection', async state => {
    projectQueryState.available = false;
    projectQueryState.error = state.error;
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(state.online);
    renderDetail();
    expect(await screen.findByRole('status', { name: 'Loading page content' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Project not found' })).not.toBeInTheDocument();
    onLine.mockRestore();
  });

  it('does not display navigation data belonging to another account', async () => {
    projectQueryState.available = false;
    renderDetail({
      fromNavigation: true,
      projectId: project.id,
      projectData: { ...project, userId: 'another-account', title: 'Private old project' },
    });
    expect(await screen.findByRole('heading', { name: 'Project not found' })).toBeVisible();
    expect(screen.queryByText('Private old project')).not.toBeInTheDocument();
  });
});
