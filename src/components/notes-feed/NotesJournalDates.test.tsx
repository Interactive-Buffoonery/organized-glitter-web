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

function renderJournal(from = '2026-12-01', to = '2026-12-10') {
  renderWithProviders(
    <AuthProvider>
      <EmptyJournal />
    </AuthProvider>,
    { initialRoute: `/notes?collection=weekend&from=${from}&to=${to}` }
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

it.each([
  ['2027-04-01', '2027-04-30', 'Apr 1–30, 2027'],
  ['2027-04-15', '2027-05-15', 'Apr 15–May 15, 2027'],
  ['2027-12-15', '2028-01-15', 'Dec 15, 2027–Jan 15, 2028'],
  ['2027-04-01', '2027-04-01', 'Apr 1, 2027'],
])('marks the compact range from %s to %s as selected', (from, to, label) => {
  renderJournal(from, to);
  expect(screen.getByRole('button', { name: label, exact: true })).toHaveAttribute(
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
  expect(
    screen.getByRole('heading', { name: 'No notes in this collection yet' })
  ).toBeInTheDocument();
});
