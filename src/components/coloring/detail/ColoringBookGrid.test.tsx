import { Route, Routes, useNavigate } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { renderWithProviders } from '@/test-utils';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { ColoringPageNavigation } from './page/ColoringPageDetailHeader';
import { ColoringBookPagesSection } from './ColoringBookPagesSection';

function BrowserBack() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Browser Back
    </button>
  );
}

it.each(['second visit', 'status change'])(
  'returns to the opened tile after a %s',
  async scenario => {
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
              <>
                <BrowserBack />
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
              </>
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

    if (scenario === 'second visit') {
      await user.click(screen.getByRole('button', { name: 'Done 1' }));
      await user.selectOptions(screen.getByRole('combobox', { name: 'Go to page' }), 'page-24');
    } else {
      await user.click(screen.getByRole('button', { name: 'Not started 23' }));
    }

    const tile = () => screen.getByRole('link', { name: /^Open page 24\./ });
    if (scenario === 'second visit') expect(tile()).toHaveFocus();
    await user.click(tile());
    if (scenario === 'status change') pages[23] = { ...pages[23], status: 'completed' };
    await user.click(screen.getByRole('link', { name: 'Back to Garden' }));
    await waitFor(() => expect(tile()).toHaveFocus());

    if (scenario === 'second visit') {
      await user.click(screen.getByRole('button', { name: 'Browser Back' }));
      await user.click(await screen.findByRole('link', { name: 'Back to Garden' }));
      await waitFor(() => expect(tile()).toHaveFocus());
    }
  }
);
