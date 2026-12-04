import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMediumPicker } from '../useMediumPicker';
import type { ColoringMediumRecord, ColoringMediumType } from '@/types/coloringMedium';

const createMedium = vi.hoisted(() => ({ mutateAsync: vi.fn(), isPending: false }));
const usage = vi.hoisted(() => ({ data: undefined as Record<string, number> | undefined }));
const notify = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/mutations/coloring/useColoringMediumMutations', () => ({
  useCreateColoringMedium: () => createMedium,
}));
vi.mock('@/hooks/queries/coloring/useColoringMediumUsage', () => ({
  useColoringMediumUsage: () => ({ data: usage.data, isFetched: usage.data !== undefined }),
}));
vi.mock('@/lib/notifications', () => ({ notify }));

const medium = (id: string, name: string, type: ColoringMediumType = 'colored_pencil') =>
  ({ id, name, type, brand: '', colorCount: 0, notes: '' }) as ColoringMediumRecord;

const mediums = [
  medium('gel', 'Gelly Roll', 'gel_pen'),
  medium('poly', 'Polychromos'),
  medium('pris', 'Prismacolor Premier'),
  medium('veri', 'Prismacolor Verithin'),
  medium('posca', 'Posca', 'acrylic_paint_pen'),
  medium('lum', 'Luminance'),
  medium('ohuhu', 'Ohuhu', 'alcohol_marker'),
];

function setup(selectedMediumIds: string[] = []) {
  const toggleMedium = vi.fn().mockResolvedValue(null);
  const hook = renderHook(
    ({ selected }) =>
      useMediumPicker(mediums, { isPending: false, selectedMediumIds: selected, toggleMedium }),
    { initialProps: { selected: selectedMediumIds } }
  );
  return { ...hook, toggleMedium };
}

const names = (items: ColoringMediumRecord[]) => items.map(item => item.name);

describe('useMediumPicker', () => {
  beforeEach(() => {
    usage.data = undefined;
    createMedium.mutateAsync.mockReset();
    notify.mockReset();
  });

  it('suggests chosen mediums first, then the five used most', () => {
    usage.data = { ohuhu: 9, posca: 7, lum: 4, gel: 3, poly: 2, veri: 1 };
    const { result } = setup(['pris']);
    expect(names(result.current.suggestions)).toEqual([
      'Prismacolor Premier',
      'Ohuhu',
      'Posca',
      'Luminance',
      'Gelly Roll',
      'Polychromos',
    ]);
  });

  it('falls back to alphabetical suggestions without usage counts', () => {
    usage.data = {};
    const { result } = setup();
    expect(names(result.current.suggestions)).toEqual([
      'Gelly Roll',
      'Luminance',
      'Ohuhu',
      'Polychromos',
      'Posca',
    ]);
  });

  it('keeps a suggestion in place after it is unticked', () => {
    usage.data = {};
    const { result, rerender } = setup(['veri']);
    const before = names(result.current.suggestions);
    rerender({ selected: [] });
    expect(names(result.current.suggestions)).toEqual(before);
  });

  it('filters by name or brand and groups the sheet list with chosen first', () => {
    usage.data = {};
    const { result } = setup(['pris']);
    act(() => result.current.setSearch('PRIS'));
    expect(result.current.sections.map(section => [section.id, names(section.items)])).toEqual([
      ['selected', ['Prismacolor Premier']],
      ['colored_pencil', ['Prismacolor Verithin']],
    ]);
    expect(result.current.hasExactMatch).toBe(false);
    act(() => result.current.setSearch('posca '));
    expect(result.current.hasExactMatch).toBe(true);
  });

  it('groups every type in a stable order when nothing is typed', () => {
    usage.data = {};
    const { result } = setup(['posca']);
    expect(result.current.sections.map(section => section.id)).toEqual([
      'selected',
      'colored_pencil',
      'alcohol_marker',
      'gel_pen',
    ]);
    expect(names(result.current.sections[1].items)).toEqual([
      'Luminance',
      'Polychromos',
      'Prismacolor Premier',
      'Prismacolor Verithin',
    ]);
  });

  it('lists a medium of a type this app does not know under Other', () => {
    usage.data = {};
    const future = medium('future', 'Future Crayon', 'oil_pastel' as ColoringMediumType);
    const { result } = renderHook(() =>
      useMediumPicker([...mediums, future], {
        isPending: false,
        selectedMediumIds: [],
        toggleMedium: vi.fn(),
      })
    );
    const other = result.current.sections.find(section => section.id === 'other');
    expect(other && names(other.items)).toEqual(['Future Crayon']);
  });

  it('adds a medium, selects it and clears the search', async () => {
    createMedium.mutateAsync.mockResolvedValue(medium('new', 'Zig Clean Color'));
    const { result, toggleMedium } = setup();
    act(() => result.current.setSearch('zig'));
    const values = { name: 'Zig Clean Color', type: 'water_based_marker' as const };
    await act(async () => {
      expect(await result.current.add({ ...values, brand: '', colorCount: '', notes: '' })).toBe(
        true
      );
    });
    expect(createMedium.mutateAsync).toHaveBeenCalledWith(expect.objectContaining(values));
    expect(toggleMedium).toHaveBeenCalledWith('new', true);
    expect(result.current.search).toBe('');
  });

  it('reports a failed add without selecting anything', async () => {
    createMedium.mutateAsync.mockRejectedValue(new Error('Name taken'));
    const { result, toggleMedium } = setup();
    await act(async () => {
      expect(
        await result.current.add({
          name: 'Posca',
          type: 'other',
          brand: '',
          colorCount: '',
          notes: '',
        })
      ).toBe(false);
    });
    expect(toggleMedium).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', description: 'Name taken' })
    );
  });

  it('flips a medium through the page selection', () => {
    const { result, toggleMedium } = setup(['pris']);
    act(() => result.current.toggle('pris'));
    act(() => result.current.toggle('poly'));
    expect(toggleMedium).toHaveBeenNthCalledWith(1, 'pris', false);
    expect(toggleMedium).toHaveBeenNthCalledWith(2, 'poly', true);
  });
});
