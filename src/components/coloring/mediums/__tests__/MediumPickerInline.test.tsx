import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediumPickerInline } from '../MediumPickerInline';
import type { ColoringMediumRecord, ColoringMediumType } from '@/types/coloringMedium';

const createMedium = vi.hoisted(() => ({ mutateAsync: vi.fn(), isPending: false }));
const device = vi.hoisted(() => ({ isPhone: false }));

vi.mock('@/hooks/use-mobile', () => ({ useMobileDevice: () => device }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/mutations/coloring/useColoringMediumMutations', () => ({
  useCreateColoringMedium: () => createMedium,
}));
vi.mock('@/hooks/queries/coloring/useColoringMediumUsage', () => ({
  useColoringMediumUsage: () => ({ data: {}, isFetched: true }),
}));

const medium = (id: string, name: string, type: ColoringMediumType = 'colored_pencil') =>
  ({ id, name, type, brand: '', colorCount: 0, notes: '' }) as ColoringMediumRecord;

const mediums = [
  medium('pris', 'Prismacolor Premier'),
  medium('veri', 'Prismacolor Verithin'),
  medium('gel', 'Gelly Roll', 'gel_pen'),
];

function renderPicker(
  list: ColoringMediumRecord[],
  selectedMediumIds: string[] = [],
  isPending = false
) {
  const toggleMedium = vi.fn().mockResolvedValue(null);
  render(
    <MemoryRouter>
      <MediumPickerInline
        mediums={list}
        isLoading={false}
        selection={{ isPending, selectedMediumIds, toggleMedium }}
      />
    </MemoryRouter>
  );
  return toggleMedium;
}

describe('MediumPickerInline', () => {
  beforeEach(() => {
    createMedium.mutateAsync.mockReset();
    device.isPhone = false;
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    Element.prototype.setPointerCapture ??= vi.fn();
    Element.prototype.releasePointerCapture ??= vi.fn();
  });

  it('opens straight to the quick add form when there are no mediums', () => {
    renderPicker([]);
    expect(screen.getByText(/No coloring mediums yet/)).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(screen.getByLabelText('Type')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Brand/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Manage coloring mediums' })).toHaveAttribute(
      'href',
      '/options/coloring-mediums'
    );
    expect(screen.queryByRole('button', { name: /All mediums/ })).toBeNull();
  });

  it('adds a new medium and uses it on the page', async () => {
    createMedium.mutateAsync.mockResolvedValue(medium('new', 'Posca'));
    const toggleMedium = renderPicker(mediums);
    await userEvent.click(screen.getByRole('button', { name: 'New coloring medium' }));
    await userEvent.type(screen.getByLabelText('Name'), 'Posca');
    await userEvent.click(screen.getByRole('button', { name: 'Add and use' }));
    expect(createMedium.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Posca', type: 'colored_pencil' })
    );
    expect(toggleMedium).toHaveBeenCalledWith('new', true);
    expect(screen.queryByLabelText('Name')).toBeNull();
  });

  it('toggles a suggested medium', async () => {
    const toggleMedium = renderPicker(mediums, ['pris']);
    const chosen = screen.getByRole('button', { name: 'Prismacolor Premier' });
    expect(chosen).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Gelly Roll' }));
    expect(toggleMedium).toHaveBeenCalledWith('gel', true);
  });

  it('holds every medium still while a change is saving', async () => {
    const toggleMedium = renderPicker(mediums, ['pris'], true);
    const chip = screen.getByRole('button', { name: 'Gelly Roll' });
    expect(chip).toHaveAttribute('aria-disabled', 'true');
    expect(chip).toBeEnabled();
    await userEvent.click(chip);
    await userEvent.click(screen.getByRole('button', { name: 'All coloring mediums (3)' }));
    const sheet = await screen.findByRole('dialog');
    for (const checkbox of within(sheet).getAllByRole('checkbox')) {
      expect(checkbox).toHaveAttribute('aria-disabled', 'true');
      expect(checkbox).toBeEnabled();
      await userEvent.click(checkbox);
    }
    await userEvent.click(within(sheet).getByText('Prismacolor Verithin'));
    expect(toggleMedium).not.toHaveBeenCalled();
  });

  it('offers to add what was searched for in the full list', async () => {
    createMedium.mutateAsync.mockResolvedValue(medium('zig', 'Zig Clean Color'));
    const toggleMedium = renderPicker(mediums);
    await userEvent.click(screen.getByRole('button', { name: 'All coloring mediums (3)' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.type(within(sheet).getByRole('searchbox'), 'pris');
    expect(within(sheet).getByRole('checkbox', { name: 'Prismacolor Verithin' })).toBeVisible();
    expect(within(sheet).getByRole('button', { name: 'Add "pris"' })).toBeInTheDocument();

    await userEvent.clear(within(sheet).getByRole('searchbox'));
    await userEvent.type(within(sheet).getByRole('searchbox'), 'Zig Clean Color');
    expect(within(sheet).getByText(/Nothing called that yet/)).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Name')).toHaveValue('Zig Clean Color');
    await userEvent.type(within(sheet).getByLabelText(/Brand/), 'Kuretake');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add and use' }));
    expect(createMedium.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Zig Clean Color', brand: 'Kuretake' })
    );
    expect(toggleMedium).toHaveBeenCalledWith('zig', true);
  });

  it('ticks a medium in the full list', async () => {
    const toggleMedium = renderPicker(mediums, ['pris']);
    await userEvent.click(screen.getByRole('button', { name: 'All coloring mediums (3)' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('On this page')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Prismacolor Premier' }));
    expect(toggleMedium).toHaveBeenCalledWith('pris', false);
  });

  it('closes the phone drawer with its close button', async () => {
    device.isPhone = true;
    renderPicker(mediums);
    await userEvent.click(screen.getByRole('button', { name: 'All coloring mediums (3)' }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(drawer).toHaveAttribute('data-state', 'closed');
    // jsdom resolves the exit animation but never dispatches its end event.
    const animationName = getComputedStyle(drawer).animationName;
    fireEvent(
      drawer,
      Object.assign(new Event('animationend', { bubbles: true }), { animationName })
    );
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
