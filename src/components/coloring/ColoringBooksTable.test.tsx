import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import ColoringBooksTable from './ColoringBooksTable';

it('only shows metadata columns populated by at least one visible book', () => {
  const book = { id: 'one', title: 'Sketches', status: 'in_progress', totalPages: 4 } as const;
  const table = (metadata: { publisherName?: string; bookFormat?: 'pdf' }) => (
    <MemoryRouter>
      <ColoringBooksTable
        books={[book, { ...book, id: 'two', title: 'Flowers', ...metadata }]}
        sortField="title"
        sortDirection="asc"
        onSort={() => {}}
      />
    </MemoryRouter>
  );
  const { rerender } = render(table({ publisherName: 'Sunrise' }));
  expect(screen.getByRole('columnheader', { name: 'Publisher' })).toBeVisible();
  expect(screen.queryByRole('columnheader', { name: 'Format' })).toBeNull();
  rerender(table({ bookFormat: 'pdf' }));
  expect(screen.queryByRole('columnheader', { name: 'Publisher' })).toBeNull();
  expect(screen.getByRole('columnheader', { name: 'Format' })).toBeVisible();
});
