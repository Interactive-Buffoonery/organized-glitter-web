import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { FilterStateProvider, useFilterState } from '@/contexts/FilterContext/FilterStateContext';
import { StatusChips } from './StatusChips';

function FilteredLibrary() {
  const { filters, setFilters } = useFilterState();
  return (
    <>
      <StatusChips
        value={filters.activeStatus}
        options={[
          { value: 'everything', label: 'All' },
          { value: 'progress', label: 'In progress', count: 1 },
        ]}
        onChange={activeStatus => setFilters({ activeStatus })}
      />
      <output>{filters.searchTerm}</output>
    </>
  );
}

it('clears the selected project status without clearing the Library search', async () => {
  render(
    <FilterStateProvider
      isMobilePhone={false}
      initialFilters={{ activeStatus: 'progress', searchTerm: 'rainbow' }}
    >
      <FilteredLibrary />
    </FilterStateProvider>
  );
  await userEvent.setup().click(screen.getByRole('button', { name: 'In progress 1' }));
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('status')).toHaveTextContent('rainbow');
});
