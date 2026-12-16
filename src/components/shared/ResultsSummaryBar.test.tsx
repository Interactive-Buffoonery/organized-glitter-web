import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { getDefaultColoringFilters } from '@/contexts/ColoringFilterContext/types';
import { bookFilters } from './libraryFilters';
import ResultsSummaryBar from './ResultsSummaryBar';

function BookResults() {
  const [filters, setFilters] = useState({
    ...getDefaultColoringFilters(),
    selectedTags: ['garden', 'pets'],
  });
  const chips = bookFilters({
    filters,
    setFilters: patch =>
      setFilters(current => ({
        ...current,
        ...(typeof patch === 'function' ? patch(current) : patch),
      })),
    tags: [
      { id: 'garden', name: 'Flowers' },
      { id: 'pets', name: 'Cats' },
    ],
    publishers: [],
    illustrators: [],
  });
  return (
    <ResultsSummaryBar
      item="book"
      isLoading={false}
      totalItems={1}
      filters={chips}
      onClearAll={() => setFilters(getDefaultColoringFilters())}
    />
  );
}

it('removes only the chosen book tag and hides Clear filters when one chip remains', async () => {
  render(<BookResults />);
  expect(screen.getByRole('button', { name: 'Clear filters' })).toBeVisible();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Remove Flowers filter' }));
  expect(screen.getByRole('button', { name: 'Remove Cats filter' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Remove Flowers filter' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
});
