import { Route, Routes } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { renderWithProviders } from '@/test-utils';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { ColoringPageNavigation } from './page/ColoringPageDetailHeader';
import { ColoringBookPagesSection } from './ColoringBookPagesSection';

it('finds a page outside the filter and returns to it from page details', async () => {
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
      <Routes>
        <Route
          path="/coloring/:bookId"
          element={
            <ColoringBookPagesSection
              accountId="owner"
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
          }
        />
        <Route
          path="/coloring/:bookId/pages/:pageId"
          element={
            <ColoringPageNavigation
              book={book}
              previousPage={null}
              nextPage={null}
              returnTo="/dashboard?craft=coloring"
              onEdit={() => {}}
              onLogProgress={() => {}}
            />
          }
        />
      </Routes>
    </AuthProvider>,
    { initialRoute: '/coloring/book' }
  );

  await user.click(screen.getByRole('button', { name: 'Done 1' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Go to page' }), 'page-24');

  const tile = () => screen.getByRole('link', { name: /^Open page 24\./ });
  expect(tile()).toHaveFocus();
  await user.click(tile());
  await user.click(screen.getByRole('link', { name: 'Back to Garden' }));
  await waitFor(() => expect(tile()).toHaveFocus());
});
