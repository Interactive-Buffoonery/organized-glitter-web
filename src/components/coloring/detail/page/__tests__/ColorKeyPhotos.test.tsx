import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ColorKeyPhotos } from '../ColorKeyPhotos';

type Kind = 'strip' | 'swatch';
const state = vi.hoisted(() => ({
  references: {} as Partial<Record<'strip' | 'swatch', { notes: string; photos: string[] }>>,
  pending: {} as Partial<Record<'strip' | 'swatch', boolean>>,
  paused: {} as Partial<Record<'strip' | 'swatch', boolean>>,
  save: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/hooks/queries/coloring/useColorReference', () => ({
  useColorReference: (_pageId: string, _userId: string, kind: Kind) => ({
    data: state.pending[kind] ? undefined : (state.references[kind] ?? null),
    isPending: !!state.pending[kind],
    fetchStatus: state.paused[kind] ? 'paused' : 'idle',
    isError: false,
    refetch: vi.fn(),
  }),
  useColorReferenceImages: (reference: null | { photos: string[] }) => ({
    data: reference?.photos.map(filename => ({
      filename,
      thumbnail: `/thumb/${filename}`,
      tile: `/tile/${filename}`,
      original: `/full/${filename}`,
    })),
  }),
}));
vi.mock('@/hooks/mutations/coloring/useSaveColorReference', () => ({
  useSaveColorReference: (pageId: string, userId: string, kind: Kind) => ({
    mutateAsync: (change: unknown) => state.save(pageId, userId, kind, change),
    isPending: false,
  }),
}));
vi.mock('@/components/image/PrivateFileImage', () => ({
  PrivateFileImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const photos = (count: number, prefix: string) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}.jpg`);
const selectedTab = () => screen.getByRole('tab', { selected: true });

beforeEach(() => {
  state.references = {};
  state.pending = {};
  state.paused = {};
  state.save.mockReset().mockResolvedValue(null);
});

describe('Color key photos toggle', () => {
  it.each([
    { strip: 0, swatch: 0, expected: /^Color strip/ },
    { strip: 2, swatch: 0, expected: /^Color strip/ },
    { strip: 0, swatch: 1, expected: /^Swatches/ },
    { strip: 3, swatch: 2, expected: /^Swatches/ },
  ])(
    'opens on the kind with photos (strip $strip, swatch $swatch)',
    ({ strip, swatch, expected }) => {
      state.references = {
        strip: { notes: '', photos: photos(strip, 's') },
        swatch: { notes: '', photos: photos(swatch, 'w') },
      };
      render(<ColorKeyPhotos pageId="page-1" />);
      expect(screen.getByRole('tablist', { name: 'Color key photos' })).toBeInTheDocument();
      expect(selectedTab()).toHaveAccessibleName(expected);
    }
  );

  it('reads each count with its tab and drops the badge when a kind is empty', () => {
    state.references = {
      strip: { notes: '', photos: [] },
      swatch: { notes: '', photos: photos(2, 'w') },
    };
    render(<ColorKeyPhotos pageId="page-1" />);
    expect(screen.getByRole('tab', { name: 'Swatches, 2 photos' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Color strip' })).toBeInTheDocument();
  });

  it('reads a single photo in the singular', () => {
    state.references = { strip: { notes: '', photos: photos(1, 's') } };
    render(<ColorKeyPhotos pageId="page-1" />);
    expect(screen.getByRole('tab', { name: 'Color strip, 1 photo' })).toBeInTheDocument();
  });

  it('shows each kind in its own panel with its own empty state', async () => {
    const user = userEvent.setup();
    render(<ColorKeyPhotos pageId="page-1" />);
    const stripPanel = screen.getByRole('tabpanel');
    expect(within(stripPanel).getByText('No photo of the strip yet')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Swatches' }));
    const swatchPanel = screen.getByRole('tabpanel');
    expect(swatchPanel).toHaveAccessibleName('Swatches');
    expect(within(swatchPanel).getByText('No swatch photo yet')).toBeInTheDocument();
    expect(
      within(swatchPanel).getByText('Add a photo of your swatch sheet for this page.')
    ).toBeInTheDocument();
    expect(screen.getByText('No photo of the strip yet')).not.toBeVisible();
  });

  it('keeps separate note drafts while switching between strip and swatches', async () => {
    const user = userEvent.setup();
    render(<ColorKeyPhotos pageId="page-1" />);
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await user.type(screen.getByRole('textbox'), 'Strip draft');
    await user.click(screen.getByRole('tab', { name: 'Swatches' }));
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await user.type(screen.getByRole('textbox'), 'Swatch draft');
    await user.click(screen.getByRole('tab', { name: 'Color strip' }));
    expect(screen.getByRole('textbox')).toHaveValue('Strip draft');
    await user.click(screen.getByRole('tab', { name: 'Swatches' }));
    expect(screen.getByRole('textbox')).toHaveValue('Swatch draft');
  });

  it('moves between tabs with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<ColorKeyPhotos pageId="page-1" />);
    await user.tab();
    expect(screen.getByRole('tab', { name: 'Color strip' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Swatches' })).toHaveFocus();
    expect(selectedTab()).toHaveAccessibleName('Swatches');
    await user.keyboard('{ArrowLeft}');
    expect(selectedTab()).toHaveAccessibleName('Color strip');
  });

  it('keeps a manual choice when photos arrive for the other kind', async () => {
    const user = userEvent.setup();
    const view = render(<ColorKeyPhotos pageId="page-1" />);
    await user.click(screen.getByRole('tab', { name: 'Swatches' }));
    state.references = { strip: { notes: '', photos: photos(1, 's') } };
    view.rerender(<ColorKeyPhotos pageId="page-1" />);
    expect(selectedTab()).toHaveAccessibleName('Swatches');
  });

  it.each([
    {
      name: 'waits for both kinds before choosing a tab',
      first: { pending: { swatch: true }, paused: {}, references: {} },
      then: { pending: {}, references: { swatch: { notes: '', photos: photos(1, 'w') } } },
      expected: /^Swatches/,
    },
    {
      name: 'shows the loaded strip while swatches wait offline, and keeps it after',
      first: {
        pending: { swatch: true },
        paused: { swatch: true },
        references: { strip: { notes: 'Strip notes', photos: [] } },
      },
      then: {
        pending: {},
        paused: {},
        references: { swatch: { notes: '', photos: photos(1, 'w') } },
      },
      expected: /^Color strip/,
    },
    {
      name: 'stays on Swatches when its last photo goes away',
      first: {
        pending: {},
        paused: {},
        references: { swatch: { notes: '', photos: photos(1, 'w') } },
      },
      then: { pending: {}, references: { swatch: { notes: '', photos: [] } } },
      expected: /^Swatches/,
    },
    {
      name: 'stays on Color strip when a swatch arrives later',
      first: { pending: {}, paused: {}, references: {} },
      then: { pending: {}, references: { swatch: { notes: '', photos: photos(1, 'w') } } },
      expected: /^Color strip/,
    },
  ])('$name', ({ first, then, expected }) => {
    Object.assign(state, first);
    const view = render(<ColorKeyPhotos pageId="page-1" />);
    if (first.paused.swatch) expect(selectedTab()).toHaveAccessibleName(expected);
    else if (first.pending.swatch) expect(screen.queryByRole('tabpanel')).toBeNull();
    Object.assign(state, then);
    view.rerender(<ColorKeyPhotos pageId="page-1" />);
    expect(selectedTab()).toHaveAccessibleName(expected);
  });

  it('saves to the kind in view', async () => {
    state.references = { swatch: { notes: '', photos: photos(1, 'w') } };
    const user = userEvent.setup();
    render(<ColorKeyPhotos pageId="page-1" />);
    await user.click(screen.getByRole('button', { name: 'Remove swatch photo 1' }));
    expect(screen.getByText('Remove this swatch photo?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(state.save).toHaveBeenCalledWith('page-1', 'owner', 'swatch', {
      action: 'remove',
      filename: 'w1.jpg',
    });
  });
});
