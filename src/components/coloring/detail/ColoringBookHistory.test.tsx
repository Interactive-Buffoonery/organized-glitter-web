import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import type { ColoringPageProgressNoteDTO } from '@/services/pocketbase/coloringPageProgressNotes.service';
import { renderWithProviders } from '@/test-utils';
import { ColoringBookHistoryEntries } from './ColoringBookHistory';

const pages = [
  { id: 'revealed', pageNumber: 4, revealedSubject: 'Fox' } as ColoringPageDTO,
  { id: 'hidden', pageNumber: 7, revealedSubject: '' } as ColoringPageDTO,
];
const notes: ColoringPageProgressNoteDTO[] = [
  {
    id: 'text',
    pageId: 'revealed',
    content: 'Picked a palette',
    date: '2026-12-02',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'hidden',
    pageId: 'hidden',
    content: 'Secret subject',
    imageUrl: '/spoiler.png',
    date: '2026-11-01',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'photo',
    pageId: 'revealed',
    content: 'Painted the foliage',
    imageUrl: '/progress.png',
    date: '2026-10-03',
    createdAt: '',
    updatedAt: '',
  },
];

it('builds the grid month list from photo entries and opens the originating page from a preview', async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <ColoringBookHistoryEntries
      bookId="book"
      isMystery={false}
      pages={pages}
      notes={[notes[0], notes[2]]}
      returnTo="/dashboard?craft=coloring"
    />
  );

  expect(screen.getByRole('heading', { name: 'December 2026' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Grid' }));
  expect(screen.getByRole('option', { name: 'October 2026' })).toBeVisible();
  expect(screen.queryByRole('option', { name: 'December 2026' })).toBeNull();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Jump to month' }), '2026-10');
  expect(screen.getByRole('heading', { name: 'October 2026' })).toHaveFocus();
  await user.click(
    screen.getByRole('button', { name: 'View page 4 progress from October 3, 2026' })
  );
  expect(screen.getByRole('link', { name: 'Page 4' })).toHaveAttribute(
    'href',
    '/coloring/book/pages/revealed?returnTo=%2Fdashboard%3Fcraft%3Dcoloring'
  );
});

it('omits unrevealed progress text and photos from book history', async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <ColoringBookHistoryEntries
      bookId="book"
      isMystery
      pages={pages}
      notes={notes}
      returnTo="/dashboard?craft=coloring"
    />
  );

  expect(screen.queryByText('Secret subject')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Page 7' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Grid' }));
  expect(screen.queryByRole('button', { name: /^View page 7 progress/ })).toBeNull();
});

it('loads the grid thumbnail and then the larger preview once a photo is selected', async () => {
  const user = userEvent.setup();
  const original = '/api/files/coloring_page_progress_notes/photo/fox.jpg';
  renderWithProviders(
    <ColoringBookHistoryEntries
      bookId="book"
      isMystery={false}
      pages={pages}
      notes={[{ ...notes[2], imageUrl: original }]}
      returnTo="/dashboard?craft=coloring"
    />
  );

  await user.click(screen.getByRole('button', { name: 'Grid' }));
  const tile = screen.getByRole('button', { name: /^View page 4 progress/ });
  expect(tile.querySelector('img')).toHaveAttribute('src', `${original}?thumb=480x600f`);
  await user.click(tile);
  expect(screen.getByRole('img')).toHaveAttribute('src', `${original}?thumb=960x1200f`);
});
