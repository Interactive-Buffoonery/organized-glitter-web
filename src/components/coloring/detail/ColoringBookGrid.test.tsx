import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { renderWithProviders } from '@/test-utils';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { ColoringBookPagesSection } from './ColoringBookPagesSection';

it('finds a page beyond the initial grid while a different status is selected', async () => {
  const user = userEvent.setup();
  const book = {
    id: 'book',
    title: 'Garden',
    totalPages: 24,
    completedPages: 1,
  } as ColoringBookDTO;
  const pages = Array.from(
    { length: 24 },
    (_, index) =>
      ({
        id: `page-${index + 1}`,
        pageNumber: index + 1,
        status: index === 0 ? 'completed' : 'not_started',
        photos: [],
      }) as ColoringPageDTO
  );

  renderWithProviders(
    <AuthProvider>
      <ColoringBookPagesSection
        book={book}
        pages={pages}
        isLoading={false}
        error={null}
        hasLoadedData
        isFetching={false}
        isRetrying={false}
        onRetry={() => {}}
        returnTo="/dashboard?craft=coloring"
      />
    </AuthProvider>
  );

  await user.click(screen.getByRole('button', { name: 'Done 1' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Go to page' }), 'page-24');

  expect(screen.getByRole('link', { name: /^Open page 24\./ })).toHaveFocus();
});
