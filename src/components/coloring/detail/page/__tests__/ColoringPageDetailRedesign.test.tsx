import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ColoringPageDateLine } from '../ColoringPageDateLine';
import { DetailProgressFeed } from '@/components/projects/timeline/DetailProgressFeed';
import { FinishDatePrompt } from '../FinishDatePrompt';
import { ColoringPageDetailHeader } from '../ColoringPageDetailHeader';
import { ColoringPageCommandPanel } from '../ColoringPageCommandPanel';
import { useColoringPageLifecycleDates } from '@/hooks/coloring/useColoringPageLifecycleDates';
import { useColoringPageMediumSelection } from '@/hooks/coloring/useColoringPageMediumSelection';
import { useColoringPageMysteryReveal } from '@/hooks/coloring/useColoringPageMysteryReveal';
import { useColoringPageStatusAction } from '@/hooks/coloring/useColoringPageStatusAction';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/hooks/queries/coloring/useColorKeys', () => ({ useColorKeys: () => ({}) }));

const selectedIds = ['pencil'];
const noMediums: string[] = [];

function CommandPanel({ mediumIds = selectedIds }: { mediumIds?: string[] }) {
  const [editOpen, setEditOpen] = useState(false);
  const page: ColoringPageDTO = {
    id: 'page',
    bookId: 'book',
    pageNumber: 7,
    photos: [],
    mediumIds,
    revealedSubject: '',
    revealedAt: '',
    createdAt: '',
    updatedAt: '',
    status: 'in_progress',
    startedAt: '',
    completedAt: '',
  };
  const executor = { isPending: false, execute: vi.fn() };
  const userTimezone = 'America/New_York';
  return (
    <ColoringPageCommandPanel
      page={page}
      book={{ id: 'book', title: 'Book', totalPages: 30 } as ColoringBookDTO}
      mediums={[
        {
          id: 'pencil',
          userId: 'user',
          name: 'Prismacolor',
          type: 'colored_pencil',
          brand: '',
          colorCount: 0,
          notes: '',
          createdAt: '',
          updatedAt: '',
        },
      ]}
      isMediumsLoading={false}
      userTimezone={userTimezone}
      statusAction={useColoringPageStatusAction(page, executor)}
      lifecycleDates={useColoringPageLifecycleDates(page, userTimezone, executor)}
      mediumSelection={useColoringPageMediumSelection(page, executor)}
      mysteryReveal={useColoringPageMysteryReveal(page, executor, userTimezone)}
      returnTo="/coloring-books"
      editOpen={editOpen}
      onEditOpenChange={setEditOpen}
    />
  );
}

describe('Coloring page detail redesign', () => {
  function renderPanel(mediumIds = selectedIds) {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CommandPanel mediumIds={mediumIds} />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  it('shows selected mediums as facts and edits them in the page drawer', async () => {
    renderPanel();
    expect(screen.getByText('Coloring mediums')).toHaveRole('term');
    expect(screen.getByText('Prismacolor')).toHaveRole('definition');
    expect(screen.queryByRole('button', { name: 'Add details' })).toBeNull();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Edit page details' }));
    const drawer = await screen.findByRole('dialog', { name: 'Edit page' });
    expect(
      within(drawer).getByRole('button', { name: 'Prismacolor', pressed: true })
    ).toBeVisible();
  });

  it('opens the page drawer from Add details when no mediums are selected', async () => {
    renderPanel(noMediums);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add details' }));
    expect(await screen.findByRole('dialog', { name: 'Edit page' })).toBeVisible();
  });

  it.each([
    ['', '', 'add start date', 'add finish date'],
    ['2026-10-17', '', 'add finish date', 'add start date'],
    ['', '2026-10-24', 'add start date', 'add finish date'],
  ])('shows only the next missing date (%s, %s)', (startedAt, completedAt, next, hidden) => {
    render(
      <ColoringPageDateLine
        startedAt={startedAt}
        completedAt={completedAt}
        revealedAt="2026-10-20"
        userTimezone="UTC"
        onEdit={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: next })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: hidden })).toBeNull();
    expect(screen.getByText(/Revealed/)).toBeInTheDocument();
  });

  it('shows both set dates without an add link and allows editing', async () => {
    const edit = vi.fn();
    render(
      <ColoringPageDateLine
        startedAt="2026-10-17"
        completedAt="2026-10-24"
        userTimezone="UTC"
        onEdit={edit}
      />
    );
    expect(screen.queryByText(/add .* date/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Started/ }));
    expect(edit).toHaveBeenCalledWith('startedAt');
  });

  it('shows the finish prompt only for completed pages without a date', () => {
    const props = { onToday: vi.fn(), onPickDate: vi.fn() };
    const { rerender } = render(
      <FinishDatePrompt status="in_progress" completedAt="" {...props} />
    );
    expect(screen.queryByText('Did you finish it today?')).toBeNull();
    rerender(<FinishDatePrompt status="completed" completedAt="2026-10-24" {...props} />);
    expect(screen.queryByText('Did you finish it today?')).toBeNull();
    rerender(<FinishDatePrompt status="completed" completedAt="" {...props} />);
    expect(screen.getByText('Did you finish it today?')).toBeInTheDocument();
  });

  it('supports today, picking a date and dismissing the prompt', async () => {
    const today = vi.fn();
    const pick = vi.fn();
    render(
      <FinishDatePrompt status="completed" completedAt="" onToday={today} onPickDate={pick} />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Yes, today' }));
    expect(today).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Pick a date' }));
    expect(pick).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText('Did you finish it today?')).toBeNull();
  });

  it('uses the revealed subject as its single title and keeps book context', () => {
    render(
      <MemoryRouter>
        <ColoringPageDetailHeader
          book={
            {
              id: 'book',
              title: 'Mystery Patterns',
              illustratorName: 'An illustrator',
              totalPages: 30,
            } as ColoringBookDTO
          }
          page={{ pageNumber: 7, revealedSubject: 'A sleeping owl' } as ColoringPageDTO}
        />
      </MemoryRouter>
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('A sleeping owl');
    expect(screen.getByRole('link', { name: 'Mystery Patterns' })).toBeInTheDocument();
    expect(screen.getByText('Illustrated by An illustrator')).toBeInTheDocument();
    expect(screen.getByText('7 of 30')).toBeInTheDocument();
  });

  it('renders date-only journal entries without shifting the day', () => {
    render(
      <DetailProgressFeed
        craft="coloring"
        progressNotes={[
          {
            id: 'note',
            projectId: 'page',
            content: 'Picked two greens.',
            date: '2026-10-24',
            createdAt: '',
            updatedAt: '',
          },
        ]}
      />
    );
    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByText('Picked two greens.')).toBeInTheDocument();
    expect(document.querySelector('time')).toHaveAttribute('dateTime', '2026-10-24');
  });

  it('uses Page N before reveal', () => {
    render(
      <MemoryRouter>
        <ColoringPageDetailHeader
          book={{ id: 'book', title: 'Book', totalPages: 30 } as ColoringBookDTO}
          page={{ pageNumber: 7, revealedSubject: '' } as ColoringPageDTO}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page 7');
  });
});
