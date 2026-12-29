import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ColoringBookCard, type ColoringBookCardData } from './ColoringBookCard';
import ColoringBookListRow from './ColoringBookListRow';
import { getColoringCompletedPages } from './coloringBookPresentation';

describe('coloring book card', () => {
  const book = {
    id: 'book-example',
    title: 'Example Book',
    status: 'in_progress',
    totalPages: 10,
    completedPages: 0,
    completionPercentage: 0,
  } satisfies ColoringBookCardData;

  it('shows the page count and metadata in list view', () => {
    const illustratedBook = { ...book, illustratorName: 'Example Illustrator' };
    const { rerender } = render(
      <MemoryRouter>
        <ColoringBookListRow book={illustratedBook} />
      </MemoryRouter>
    );
    expect(
      within(screen.getByRole('listitem')).getByRole('link', { name: /Example Book/ })
    ).toBeVisible();
    expect(screen.getByText('Example Illustrator')).toBeInTheDocument();
    expect(screen.queryByText('No publisher')).not.toBeInTheDocument();
    expect(screen.getByText('10 pages')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <ColoringBookListRow book={{ ...illustratedBook, bookFormat: 'pdf' }} />
      </MemoryRouter>
    );
    expect(screen.getByText('PDF, Example Illustrator')).toBeInTheDocument();
  });

  it('clamps completed pages to the page total', () => {
    expect(getColoringCompletedPages({ ...book, completedPages: 12 })).toBe(10);
  });

  it('shows metadata and the clamped page count in grid view', () => {
    render(
      <MemoryRouter>
        <ColoringBookCard
          book={{ ...book, publisherName: 'Example Press', bookFormat: 'pdf', completedPages: 12 }}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Example Book' })).toBeVisible();
    expect(screen.getByText('PDF, Example Press')).toBeInTheDocument();
    expect(screen.getByText('10 of 10 pages')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });
});
