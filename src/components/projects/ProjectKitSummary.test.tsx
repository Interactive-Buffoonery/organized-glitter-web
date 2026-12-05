import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useProjectKitRelations } from '@/hooks/mutations/useProjectKitRelations';
import type { ProjectType } from '@/types/project';
import ProjectDetailView from './ProjectDetailView';
import { ProjectKitAbout } from './ProjectKitSummary';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  createArtist: vi.fn(),
  createCompany: vi.fn(),
  metadata: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/useUserTimezone', () => ({ useUserTimezone: () => 'UTC' }));
vi.mock('@/services/auth/sessionIdentity', () => ({
  captureSessionIdentity: () => ({}),
  isCurrentSessionIdentity: () => true,
}));
vi.mock('@/services/analytics-escape-hatch', () => ({ capture: vi.fn() }));
vi.mock('@/lib/notifications', () => ({ notify: vi.fn() }));
vi.mock('@/services/pocketbase/projects.service', () => ({
  projectsService: { update: mocks.update },
}));
vi.mock('@/contexts/MetadataContext', () => ({
  useMetadata: mocks.metadata,
}));
vi.mock('@/hooks/mutations/useArtistMutations', () => ({
  useCreateArtist: () => ({ mutateAsync: mocks.createArtist, isPending: false }),
}));
vi.mock('@/hooks/mutations/useCompanyMutations', () => ({
  useCreateCompany: () => ({ mutateAsync: mocks.createCompany, isPending: false }),
}));

const project: ProjectType = {
  id: 'project-1',
  userId: 'user-1',
  title: 'Aurora Wolves',
  status: 'stash',
  createdAt: '',
  updatedAt: '',
};

function About({ project }: { project: ProjectType }) {
  const relationEditors = useProjectKitRelations(project.id);
  return <ProjectKitAbout project={project} relationEditors={relationEditors} />;
}

function setup(initialData = project, responsive = false) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.progressNotes.list(project.id), []);
  const queryKey = queryKeys.projects.detail(project.id);
  function Detail({ isMobile }: { isMobile: boolean }) {
    const { data } = useQuery({
      queryKey,
      queryFn: async () => initialData,
      initialData,
      enabled: false,
    });
    return responsive ? (
      <ProjectDetailView
        project={data}
        isMobile={isMobile}
        onStatusChange={() => {}}
        onUpdateNotes={async () => {}}
        onArchive={() => {}}
        onDelete={() => {}}
        navigateToEdit={() => {}}
        user={null}
      />
    ) : (
      <About project={data} />
    );
  }
  const tree = (isMobile: boolean) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Detail isMobile={isMobile} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const { rerender } = render(tree(false));
  return { user: userEvent.setup(), setMobile: (mobile: boolean) => rerender(tree(mobile)) };
}

describe('About this kit relations', () => {
  beforeEach(() => {
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    Element.prototype.setPointerCapture ??= vi.fn();
    Element.prototype.releasePointerCapture ??= vi.fn();
    Element.prototype.scrollIntoView ??= vi.fn();
    mocks.metadata.mockReset().mockReturnValue({
      companies: [{ id: 'company-1', name: 'Jolly Gem Shop' }],
      artists: [
        { id: 'artist-1', name: 'Hannah Lynn' },
        { id: 'artist-2', name: 'Hannah Lynn' },
      ],
      isLoading: { companies: false, artists: false },
      error: { companies: null, artists: null },
    });
    mocks.createArtist.mockReset().mockResolvedValue({ id: 'new-artist', name: 'Auclair Studio' });
    mocks.createCompany
      .mockReset()
      .mockResolvedValue({ id: 'new-company', name: 'Dreamer Designs' });
    mocks.update.mockReset().mockImplementation(async (_id: string, body: FormData) => ({
      companyId: body.get('company'),
      artistId: body.get('artist'),
    }));
  });

  it.each([
    { loading: true, error: null, label: 'Saved company' },
    { loading: false, error: new Error('Could not load companies'), label: 'Saved company' },
    { loading: false, error: null, label: 'Unavailable company' },
  ])(
    'shows "$label" when loading is $loading and error is $error',
    async ({ loading, error, label }) => {
      mocks.metadata.mockReturnValue({
        companies: [],
        artists: [],
        isLoading: { companies: loading, artists: false },
        error: { companies: error, artists: null },
      });
      const { user } = setup({
        ...project,
        companyId: 'company-1',
        artist: 'Hannah Lynn',
        artistId: 'artist-2',
      });

      const company = screen.getByRole('combobox', { name: 'Company' });
      expect(company).toHaveTextContent(label);
      expect(screen.getByRole('combobox', { name: 'Artist' })).toHaveTextContent('Hannah Lynn');
      await user.click(company);
      expect(screen.getByRole('option', { name: label })).toHaveAttribute('aria-disabled', 'true');
    }
  );

  it('selects a saved company inline and clears it without writing the artist', async () => {
    const { user } = setup();
    const company = screen.getByRole('combobox', { name: 'Company' });
    expect(company).toHaveTextContent('No company');

    await user.click(company);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Jolly Gem Shop' }));
    await waitFor(() => expect(company).toHaveTextContent('Jolly Gem Shop'));
    expect(Object.fromEntries(mocks.update.mock.calls[0][1])).toEqual({ company: 'company-1' });

    await user.click(company);
    await user.click(screen.getByRole('option', { name: 'No company' }));
    await waitFor(() => expect(company).toHaveTextContent('No company'));
    expect(Object.fromEntries(mocks.update.mock.calls[1][1])).toEqual({ company: '' });
    expect(mocks.createCompany).not.toHaveBeenCalled();
  });

  it('uses the selected artist ID even when saved records have the same name', async () => {
    const { user } = setup({ ...project, artist: 'Hannah Lynn', artistId: 'artist-2' });
    const artist = screen.getByRole('combobox', { name: 'Artist' });
    expect(artist).toHaveTextContent('Hannah Lynn');

    await user.click(artist);
    const [firstArtist, secondArtist] = screen.getAllByRole('option', { name: 'Hannah Lynn' });
    expect(secondArtist).toHaveAttribute('data-state', 'checked');
    await user.click(firstArtist);
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(Object.fromEntries(mocks.update.mock.calls[0][1])).toEqual({ artist: 'artist-1' });
    expect(mocks.createArtist).not.toHaveBeenCalled();
  });

  it('retries a failed attachment after closing the add dialog without creating twice', async () => {
    let failAttachment!: (error: Error) => void;
    mocks.update.mockReturnValueOnce(
      new Promise((_, reject) => {
        failAttachment = reject;
      })
    );
    const { user } = setup();
    const addArtist = screen.getByRole('button', { name: 'Add artist' });
    await user.click(addArtist);
    const dialog = screen.getByRole('dialog', { name: 'Add artist' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Auclair Studio');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.createArtist).toHaveBeenCalledWith({ name: 'Auclair Studio' });
    expect(Object.fromEntries(mocks.update.mock.calls[0][1])).toEqual({ artist: 'new-artist' });
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog).not.toBeInTheDocument();
    await act(async () => failAttachment(new Error('Could not save project')));
    await waitFor(() => expect(addArtist).toHaveAttribute('aria-disabled', 'false'));

    await user.click(addArtist);
    const retry = screen.getByRole('dialog', { name: 'Add artist' });
    expect(within(retry).getByRole('alert')).toHaveTextContent('Try saving again');
    await user.click(within(retry).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(retry).not.toBeInTheDocument());
    expect(mocks.createArtist).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(mocks.update.mock.calls[1][1])).toEqual({ artist: 'new-artist' });
    expect(screen.getByRole('combobox', { name: 'Artist' })).toHaveTextContent('Auclair Studio');
  });

  it('creates and attaches one artist when the form receives two submits before rendering', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Add artist' }));
    const dialog = screen.getByRole('dialog', { name: 'Add artist' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Auclair Studio');
    const form = within(dialog).getByRole('button', { name: 'Save' }).closest('form')!;

    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(mocks.createArtist).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it('starts a fresh Add after the dropdown attaches a previously created artist', async () => {
    let failAttachment!: (error: Error) => void;
    mocks.update.mockReturnValueOnce(
      new Promise((_, reject) => {
        failAttachment = reject;
      })
    );
    const { user, setMobile } = setup();
    const addArtist = screen.getByRole('button', { name: 'Add artist' });
    await user.click(addArtist);
    const dialog = screen.getByRole('dialog', { name: 'Add artist' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Auclair Studio');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    mocks.metadata.mockReturnValue({
      ...mocks.metadata(),
      artists: [{ id: 'new-artist', name: 'Auclair Studio' }],
    });
    setMobile(false);
    await act(async () => failAttachment(new Error('Could not save project')));
    const artist = screen.getByRole('combobox', { name: 'Artist' });
    await waitFor(() => expect(artist).toBeEnabled());
    await user.click(artist);
    await user.click(await screen.findByRole('option', { name: 'Auclair Studio' }));
    await waitFor(() => expect(artist).toHaveTextContent('Auclair Studio'));
    await user.click(addArtist);

    const next = screen.getByRole('dialog', { name: 'Add artist' });
    expect(within(next).getByRole('textbox', { name: 'Name' })).toHaveValue('');
    expect(within(next).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the artist save pending after closing Add and switching to mobile', async () => {
    let finishCreate!: (artist: { id: string; name: string }) => void;
    let finishCompany!: (project: { companyId: string }) => void;
    mocks.createArtist.mockReturnValueOnce(
      new Promise(resolve => {
        finishCreate = resolve;
      })
    );
    mocks.update.mockReturnValueOnce(
      new Promise(resolve => {
        finishCompany = resolve;
      })
    );
    const { user, setMobile } = setup(project, true);
    const addArtist = screen.getByRole('button', { name: 'Add artist' });
    await user.click(addArtist);
    const dialog = screen.getByRole('dialog', { name: 'Add artist' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Auclair Studio');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog).not.toBeInTheDocument();
    await waitFor(() => expect(addArtist).toHaveFocus());
    await user.click(addArtist);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    setMobile(true);
    const artist = screen.getByRole('combobox', { name: 'Artist' });
    expect(artist).toBeDisabled();

    const company = screen.getByRole('combobox', { name: 'Company' });
    await user.click(company);
    await user.click(screen.getByRole('option', { name: 'Jolly Gem Shop' }));
    await waitFor(() => expect(company).toBeDisabled());

    await act(async () => finishCreate({ id: 'new-artist', name: 'Auclair Studio' }));
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(artist).toBeDisabled();
    expect(artist).toHaveTextContent('No artist');
    expect(company).toBeDisabled();

    await act(async () => finishCompany({ companyId: 'company-1' }));
    await waitFor(() => expect(company).toHaveTextContent('Jolly Gem Shop'));
    await waitFor(() => expect(artist).toHaveTextContent('Auclair Studio'));
  });

  it('creates a company with its website and selects it on the kit', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Add company' }));
    const dialog = screen.getByRole('dialog', { name: 'Add company' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Dreamer Designs');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Website URL' }),
      'https://example.com'
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(mocks.createCompany).toHaveBeenCalledWith({
      name: 'Dreamer Designs',
      website_url: 'https://example.com',
    });
    expect(Object.fromEntries(mocks.update.mock.calls[0][1])).toEqual({ company: 'new-company' });
    expect(screen.getByRole('combobox', { name: 'Company' })).toHaveTextContent('Dreamer Designs');
  });
});
