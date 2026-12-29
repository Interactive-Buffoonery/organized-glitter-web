import { Route, Routes, useNavigate } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { renderWithProviders } from '@/test-utils';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { ColoringPageNavigation } from './page/ColoringPageDetailHeader';
import { ColoringBookPagesSection } from './ColoringBookPagesSection';

function HistoryButtons() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        Browser Back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Browser Forward
      </button>
    </>
  );
}

function renderBook(accountId = 'owner') {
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

  const renderRoutes = (latestPhotos?: Record<string, string>) => (
    <AuthProvider>
      <HistoryButtons />
      <Routes>
        <Route
          path="/coloring/:bookId"
          element={
            <ColoringBookPagesSection
              accountId={accountId}
              latestPhotos={latestPhotos}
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
    </AuthProvider>
  );
  const { rerender } = renderWithProviders(renderRoutes(), { initialRoute: '/coloring/book' });

  const tile = () => screen.getByRole('link', { name: /^Open page 24\./ });
  const back = () => user.click(screen.getByRole('link', { name: 'Back to Garden' }));
  const complete = () => {
    pages[23] = { ...pages[23], status: 'completed' };
  };
  const loadPhotos = () =>
    rerender(renderRoutes(Object.fromEntries(pages.map(page => [page.id, '/progress.jpg']))));
  return { user, tile, back, complete, loadPhotos };
}

it('returns to the chosen page even after a second visit', async () => {
  const { user, tile, back } = renderBook();
  await user.click(screen.getByRole('button', { name: 'Done 1' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Go to page' }), 'page-24');
  expect(tile()).toHaveFocus();
  await user.click(tile());
  await back();
  await waitFor(() => expect(tile()).toHaveFocus());
  await user.click(screen.getByRole('button', { name: 'Browser Back' }));
  await back();
  await waitFor(() => expect(tile()).toHaveFocus());
});

it.each(['Back to book', 'Browser Forward', 'Browser Back'])(
  'reveals a page that left the filter via %s',
  async route => {
    const { user, tile, back, complete } = renderBook();
    await user.click(screen.getByRole('button', { name: 'Not started 23' }));
    await user.click(tile());
    if (route === 'Browser Forward') {
      await back();
      await waitFor(() => expect(tile()).toHaveFocus());
      await user.click(screen.getByRole('button', { name: 'Browser Back' }));
      complete();
      await user.click(screen.getByRole('button', { name: 'Browser Forward' }));
    } else {
      complete();
      if (route === 'Browser Back') {
        await user.click(screen.getByRole('button', { name: 'Browser Back' }));
      } else {
        await back();
      }
    }
    await waitFor(() => expect(tile()).toHaveFocus());
  }
);

it('keeps the list and filtered page when returning from page details', async () => {
  const { user, tile, back } = renderBook();
  await user.click(screen.getByRole('button', { name: 'Not started 23' }));
  await user.click(screen.getByRole('button', { name: 'List' }));
  await user.click(tile());
  await back();
  await waitFor(() => expect(tile()).toHaveFocus());
  expect(tile()).toHaveTextContent('Not started');
  expect(screen.getByRole('button', { name: 'Not started 23' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

it('groups filtered pages by their original numbers including the last partial group', async () => {
  const { user, tile } = renderBook();
  await user.click(screen.getByRole('button', { name: 'By tens' }));
  await user.click(screen.getByRole('button', { name: 'Not started 23' }));
  expect(screen.getByRole('heading', { name: 'Pages 21–24' })).toBeVisible();
  expect(tile()).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Done 1' }));
  expect(screen.queryByRole('heading', { name: 'Pages 21–24' })).toBeNull();
});

it('defaults to Grid when progress photos arrive after the numbered pages', () => {
  const { loadPhotos } = renderBook('progress-reader');
  expect(screen.getByRole('button', { name: 'By tens' })).toHaveAttribute('aria-pressed', 'true');
  loadPhotos();
  expect(screen.getByRole('button', { name: 'Grid' })).toHaveAttribute('aria-pressed', 'true');
});

it('moves focus to the first selectable filtered page and clears the selection on cancel', async () => {
  vi.stubEnv('OG_BETA_FEATURES', 'og-collections');
  vi.stubEnv('VITE_POCKETBASE_URL', 'http://localhost:8090');
  try {
    const { user } = renderBook('collector');
    await user.click(screen.getByRole('button', { name: 'Not started 23' }));
    const select = () => screen.getByRole('button', { name: 'Select pages' });
    await user.click(select());
    const first = screen.getByRole('checkbox', { name: /^Select page 2\./ });
    expect(first).toHaveFocus();
    const add = () => screen.getByRole('button', { name: 'Add to collections' });
    expect(add()).toBeDisabled();
    await user.keyboard(' ');
    expect(first).toBeChecked();
    expect(screen.getByText('1 selected')).toBeVisible();
    expect(add()).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(select()).toHaveFocus();
    await user.click(select());
    expect(screen.getByText('0 selected')).toBeVisible();
    expect(add()).toBeDisabled();
  } finally {
    vi.unstubAllEnvs();
  }
});
