import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { ColorKey } from '@/services/pocketbase/colorKeys.service';
import { renderWithProviders } from '@/test-utils';
import { ColorsSummary } from '../ColorsSummary';

const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  keysError: false,
  referenceError: false,
  reference: null as null | { notes: string; photos: string[] },
  swatch: null as null | { notes: string; photos: string[] },
  swatchImages: undefined as
    undefined | { filename: string; thumbnail: string; original: string }[],
  images: undefined as undefined | { filename: string; thumbnail: string; original: string }[],
  imagesError: false,
  refetch: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/hooks/queries/coloring/useColorKeys', async importOriginal => ({
  ...(await importOriginal<typeof import('@/hooks/queries/coloring/useColorKeys')>()),
  useColorKeys: () => ({
    data: state.keysError ? undefined : state.rows,
    isPending: false,
    isError: state.keysError,
    refetch: () => state.refetch('keys'),
  }),
  useSymbolRequests: () => ({ data: {} }),
  useColorKeyHistory: () => ({ data: [] }),
}));
vi.mock('@/hooks/queries/coloring/useColorReference', async importOriginal => ({
  ...(await importOriginal<typeof import('@/hooks/queries/coloring/useColorReference')>()),
  useColorReference: (_pageId: string, _userId: string, kind: 'strip' | 'swatch') => ({
    data: state.referenceError ? undefined : kind === 'strip' ? state.reference : state.swatch,
    isPending: false,
    isError: state.referenceError,
    refetch: () => state.refetch(kind),
  }),
  useColorReferenceImages: (reference: unknown) => ({
    data: reference && reference === state.swatch ? state.swatchImages : state.images,
    isError: state.imagesError,
    refetch: () => state.refetch('images'),
  }),
}));
vi.mock('@/lib/notifications', () => ({ notifyError: state.error, notifySuccess: state.success }));
vi.mock('@/components/image/PrivateFileImage', () => ({
  PrivateFileImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const key = (position: number, symbol: string, code = '', color_name = '') =>
  ({ id: `k${position}`, position, symbol, code, color_name, swatch: '' }) as ColorKey;
const photos = (count: number) => Array.from({ length: count }, (_, index) => `p${index}.jpg`);

const renderSummary = () =>
  render(
    <MemoryRouter>
      <ColorsSummary bookId="book-1" pageId="page-1" returnTo="/dashboard?craft=coloring" />
    </MemoryRouter>
  );

beforeEach(() => {
  state.rows = [];
  state.keysError = false;
  state.referenceError = false;
  state.reference = null;
  state.swatch = null;
  state.swatchImages = undefined;
  state.images = undefined;
  state.imagesError = false;
  state.refetch.mockReset();
  state.success.mockReset();
  state.error.mockReset();
});

describe('Colors summary', () => {
  it('offers one way in when nothing is tracked yet', () => {
    renderSummary();
    const track = screen.getByRole('link', { name: 'Track the colors used for this page' });
    expect(track).toHaveAttribute(
      'href',
      '/coloring/book-1/pages/page-1/colors?returnTo=%2Fdashboard%3Fcraft%3Dcoloring'
    );
    expect(screen.queryByRole('group', { name: 'Symbols on this page' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Edit colors' })).toBeNull();
  });

  it('lists the recorded colors with progress and a link to edit them', () => {
    state.rows = [key(0, 'u:0031', '654'), key(1, 'u:0032')];
    renderSummary();
    expect(screen.getByText('654')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 filled in')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit colors' })).toHaveAttribute(
      'href',
      expect.stringContaining('/coloring/book-1/pages/page-1/colors')
    );
    expect(screen.queryByRole('link', { name: 'Track the colors used for this page' })).toBeNull();
  });

  it('reveals the rest of a long palette without opening the editor', async () => {
    const user = userEvent.setup();
    state.rows = Array.from({ length: 7 }, (_, i) => key(i, `u:003${i + 1}`, String(450 + i)));
    renderSummary();
    expect(screen.queryByText('456')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show all 7 colors' }));
    expect(screen.getByRole('link', { name: /^Edit .*456/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.queryByText('456')).toBeNull();
  });

  it('opens the selected color for editing from the page summary', async () => {
    const user = userEvent.setup();
    await import('../ColorsDrawer');
    state.rows = [key(1, 'u:0031', '450'), key(2, 'u:0032', '453')];
    renderWithProviders(
      <ColorsSummary bookId="book-1" pageId="page-1" returnTo="/dashboard?craft=coloring" />
    );

    await user.click(screen.getByRole('link', { name: /^Edit .*453/ }));
    expect(await screen.findByDisplayValue('453')).toBeVisible();
  });

  it('shows photos even before any symbols are set up', () => {
    state.reference = { notes: '', photos: ['strip.jpg'] };
    state.images = [{ filename: 'strip.jpg', thumbnail: 'thumb.jpg', original: 'full.jpg' }];
    renderSummary();
    expect(screen.getByRole('img', { name: 'Strip photo 1' })).toHaveAttribute('src', 'thumb.jpg');
    expect(screen.getByRole('link', { name: 'Edit colors' })).toBeInTheDocument();
    expect(screen.queryByText(/filled in/)).toBeNull();
  });

  it('shows strip photos before swatch photos', () => {
    state.reference = { notes: '', photos: ['strip.jpg'] };
    state.images = [{ filename: 'strip.jpg', thumbnail: 'strip-thumb.jpg', original: '' }];
    state.swatch = { notes: '', photos: ['sheet.jpg', 'sheet2.jpg'] };
    state.swatchImages = state.swatch.photos.map(filename => ({
      filename,
      thumbnail: `${filename}-thumb`,
      original: '',
    }));
    renderSummary();
    const lists = screen.getAllByRole('list', { name: /photos$/ });
    expect(lists.map(list => list.getAttribute('aria-label'))).toEqual([
      'Strip photos',
      'Swatch photos',
    ]);
    expect(screen.getByRole('img', { name: 'Swatch photo 2' })).toHaveAttribute(
      'src',
      'sheet2.jpg-thumb'
    );
  });

  it('shows swatch photos alone when there is no strip', () => {
    state.swatch = { notes: '', photos: ['sheet.jpg'] };
    state.swatchImages = [{ filename: 'sheet.jpg', thumbnail: 't.jpg', original: '' }];
    renderSummary();
    expect(screen.queryByRole('list', { name: 'Strip photos' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Swatch photo 1' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Track the colors used for this page' })).toBeNull();
  });

  it('caps thumbnails at four and counts the rest', () => {
    state.reference = { notes: '', photos: photos(6) };
    state.images = photos(6).map(filename => ({ filename, thumbnail: filename, original: '' }));
    renderSummary();
    const list = screen.getByRole('list', { name: 'Strip photos' });
    expect(list.querySelectorAll('li')).toHaveLength(4);
    expect(screen.getByText('2 more photos')).toBeInTheDocument();
  });

  it('holds a place for photos that are still loading', () => {
    state.reference = { notes: '', photos: photos(2) };
    renderSummary();
    const list = screen.getByRole('list', { name: 'Strip photos' });
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('shows the color name when a row has no code', () => {
    state.rows = [key(0, 'u:0031', '', 'Lilac'), key(1, 'u:0032')];
    renderSummary();
    expect(screen.getByText('One, no code yet, Lilac')).toBeInTheDocument();
    expect(screen.getAllByText('Add code')).toHaveLength(2);
  });

  it('copies the recorded colors', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    onTestFinished(() => {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');
    });
    state.rows = [key(0, 'u:0031', '654')];
    renderSummary();
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('654'));
    expect(state.success).toHaveBeenCalledWith('Copied the colors for this page.');
  });

  it.each([
    { failure: 'imagesError', retry: ['images'] },
    { failure: 'keysError', retry: ['keys'] },
    { failure: 'referenceError', retry: ['strip', 'swatch'] },
  ] as const)('retries only the failed queries for $failure', async ({ failure, retry }) => {
    const user = userEvent.setup();
    if (failure === 'imagesError') state.reference = { notes: '', photos: photos(1) };
    state[failure] = true;
    renderSummary();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(state.refetch.mock.calls.flat().sort()).toStrictEqual(retry);
    expect(screen.queryByRole('link', { name: 'Track the colors used for this page' })).toBeNull();
  });

  it('keeps the loaded colors and the edit link when photos fail', () => {
    state.rows = [key(0, 'u:0031', '654')];
    state.referenceError = true;
    renderSummary();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the colors for this page.');
    expect(screen.getByText('654')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit colors' })).toBeInTheDocument();
  });
});
