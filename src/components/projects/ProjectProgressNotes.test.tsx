import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ProjectProgressNotes from './ProjectProgressNotes';
import type { ProjectType } from '@/types/project';
const notes = vi.hoisted(() =>
  vi.fn(() => ({ data: [], isLoading: false, error: null as Error | null }))
);
vi.mock('@/hooks/useUserTimezone', () => ({ useUserTimezone: () => 'UTC' }));
vi.mock('@/hooks/queries/useProgressNotes', () => ({
  useProgressNotesQuery: notes,
}));
vi.mock('@/hooks/mutations/useProjectDetailMutations', () => ({
  useAddProgressNoteMutation: () => ({ isPending: false }),
  useUpdateProgressNoteMutation: () => ({ isPending: false }),
  useDeleteProgressNoteMutation: () => ({ isPending: false }),
  useDeleteProgressNoteImageMutation: () => ({ isPending: false }),
}));
vi.mock('./ProgressNoteForm', () => ({
  default: () => <textarea placeholder="Add a progress note" />,
}));
const project: ProjectType = {
  id: 'kit',
  userId: 'owner',
  title: 'Fox',
  status: 'onhold',
  createdAt: '',
  updatedAt: '',
};
it('keeps the progress composer available while on hold', () => {
  render(<ProjectProgressNotes project={project} />);
  expect(screen.getByPlaceholderText('Add a progress note')).toBeVisible();
});

it('keeps the photo review open when the journal refresh fails', async () => {
  const client = new QueryClient();
  const view = () => (
    <QueryClientProvider client={client}>
      <ProjectProgressNotes project={project} />
    </QueryClientProvider>
  );
  const { rerender } = render(view());
  fireEvent.click(screen.getByRole('button', { name: 'Import photos' }));
  const picker = await screen.findByLabelText('Choose progress photos');
  notes.mockReturnValueOnce({ data: [], isLoading: false, error: new Error('Offline') });
  rerender(view());
  expect(picker).toBeInTheDocument();
});
