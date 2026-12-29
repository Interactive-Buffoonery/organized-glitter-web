import { useSearchParams } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { useCollectionScope } from '@/hooks/queries/useCollectionScope';
import { expect, it, renderWithProviders, screen, userEvent } from '@/test-utils';
import { NotesFeedEmptyState } from './NotesFeedEmptyState';
import { NotesJournalFilters } from './NotesFeedFilters';
import { NotesJournalDates } from './NotesJournalDates';
import { useNotesJournal } from './useNotesJournal';

function EmptyJournal() {
  const [params] = useSearchParams();
  const lookup = useCollectionScope(params.getAll('collection'));
  const { filters, showAllDates } = useNotesJournal(true, true, lookup);
  return (
    <>
      <NotesJournalDates journal={filters.journal} />
      <NotesJournalFilters filters={filters} />
      <NotesFeedEmptyState
        {...filters}
        dates={filters.journal.datesForQuery}
        showAllDates={showAllDates}
      />
      <output>{params.toString()}</output>
    </>
  );
}

function renderJournal() {
  renderWithProviders(
    <AuthProvider>
      <EmptyJournal />
    </AuthProvider>,
    { initialRoute: '/notes?collection=weekend&from=2026-12-01&to=2026-12-10' }
  );
}

it('starts with filters collapsed on phones', () => {
  const width = window.innerWidth;
  try {
    Object.assign(window, { innerWidth: 390 });
    renderJournal();
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  } finally {
    Object.assign(window, { innerWidth: width });
  }
});

it('marks the current range as selected', () => {
  renderJournal();
  expect(screen.getByRole('button', { name: /Dec 1, 2026 to Dec 10, 2026/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

it('recovers from an empty range without leaving the collection', async () => {
  const user = userEvent.setup();
  renderJournal();
  expect(screen.getByRole('heading', { name: 'No notes for December 1–10' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Show all dates' }));
  expect(screen.getByText('collection=weekend')).toBeInTheDocument();
});
