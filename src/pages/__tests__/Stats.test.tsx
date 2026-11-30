import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useCollectionStats, useCompletionsByMonth } from '@/hooks/queries/useStats';
import type { StatsSizeBucket } from '@/types/stats';
import Stats from '../Stats';

vi.mock('@/components/layout/MainLayout', () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/hooks/useAppReady', () => ({ useAppReady: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/hooks/useEnabledVerticals', () => ({
  useEnabledVerticals: () => ({ diamond_painting: true, coloring_books: false }),
}));
vi.mock('@/hooks/queries/useStats', () => {
  const emptyQuery = () => ({ isLoading: false, isError: false, refetch: vi.fn() });
  return {
    useStatsSummary: emptyQuery,
    useCompletionsByMonth: vi.fn(emptyQuery),
    useCompletionsYearly: emptyQuery,
    useCompletionTimeStats: emptyQuery,
    useCollectionStats: vi.fn(),
    useColoringStatsSummary: emptyQuery,
    useColoringCompletionsByMonth: emptyQuery,
    useColoringCompletionsYearly: emptyQuery,
    useColoringCompletionTimeStats: emptyQuery,
    useColoringCollectionStats: emptyQuery,
  };
});

function renderWithSizeBuckets(sizeBuckets: StatsSizeBucket[]) {
  vi.mocked(useCollectionStats).mockReturnValue({
    data: {
      generatedAt: '',
      topCompaniesGroup: { total: 0, items: [], otherCount: 0 },
      topArtistsGroup: { total: 0, items: [], otherCount: 0 },
      topTagsGroup: { total: 0, items: [], otherCount: 0 },
      topCompanies: [],
      topArtists: [],
      topTags: [],
      drillShapeSplit: [],
      kitCategorySplit: [],
      sizeBuckets,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as ReturnType<typeof useCollectionStats>);
  render(<Stats />);
  return screen.getByText('Most common size').nextElementSibling;
}

describe('Most common size', () => {
  const mini: StatsSizeBucket = { key: 'mini', label: '<30 cm', count: 1 };
  const large: StatsSizeBucket = { key: 'large', label: '70-109.9 cm', count: 17 };
  const huge: StatsSizeBucket = { key: 'huge', label: '110+ cm', count: 14 };
  const unknown: StatsSizeBucket = { key: 'unknown', label: 'Unknown', count: 20 };

  it('shows the bucket with the highest count', () => {
    expect(renderWithSizeBuckets([mini, large, huge])).toHaveTextContent(large.label);
  });

  it('breaks ties in favor of the first bucket in display order', () => {
    expect(renderWithSizeBuckets([mini, large, { ...huge, count: 17 }])).toHaveTextContent(
      large.label
    );
  });

  it('shows a placeholder when no bucket has any kits', () => {
    expect(renderWithSizeBuckets([{ ...mini, count: 0 }])).toHaveTextContent('-');
  });

  it('shows the most common measured size when more kits have an unknown size', () => {
    expect(renderWithSizeBuckets([{ ...large, count: 5 }, unknown])).toHaveTextContent(large.label);
  });

  it('shows a placeholder when all kits have an unknown size', () => {
    expect(renderWithSizeBuckets([{ ...large, count: 0 }, unknown])).toHaveTextContent('-');
  });
});

it('uses singular and plural elapsed days in monthly stats', () => {
  const months = [0, 1, 2].map((days, index) => ({
    month: index + 1,
    label: ['Jan', 'Feb', 'Mar'][index],
    count: 1,
    previousYearCount: 0,
    previousYearDelta: 1,
    averageCompletionDays: days,
  }));
  vi.mocked(useCompletionsByMonth).mockReturnValue({
    data: { generatedAt: '', year: new Date().getFullYear(), total: 3, months },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as ReturnType<typeof useCompletionsByMonth>);
  renderWithSizeBuckets([]);
  const table = within(screen.getByRole('table'));
  expect(table.getByRole('cell', { name: '0 days' })).toBeInTheDocument();
  expect(table.getByRole('cell', { name: '1 day' })).toBeInTheDocument();
  expect(table.getByRole('cell', { name: '2 days' })).toBeInTheDocument();
});

it('labels the completion chart grid on the same scale as the plotted counts', () => {
  const months = [0, 2, 5].map((count, index) => ({
    month: index + 1,
    label: ['Jan', 'Feb', 'Mar'][index],
    count,
    previousYearCount: 0,
    previousYearDelta: count,
    averageCompletionDays: 1,
  }));
  vi.mocked(useCompletionsByMonth).mockReturnValue({
    data: { generatedAt: '', year: new Date().getFullYear(), total: 7, months },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as ReturnType<typeof useCompletionsByMonth>);
  renderWithSizeBuckets([]);
  const chart = screen.getByRole('group', { name: /completion chart/i });
  const plottedPoints = chart.querySelectorAll('[data-chart-point-dot]');
  const ticks = [...chart.querySelectorAll('text')];
  expect(ticks.map(tick => tick.textContent)).toEqual(['5', '3', '2', '0']);
  for (const [pointIndex, tickIndex] of [
    [0, 3],
    [1, 2],
    [2, 0],
  ]) {
    expect(ticks[tickIndex].getAttribute('y')).toBe(plottedPoints[pointIndex].getAttribute('cy'));
  }
  expect(within(screen.getByRole('table')).getByRole('cell', { name: '5' })).toBeInTheDocument();
});

it.each([
  { chartWidth: 300, labelWidth: 20, hiddenLabels: [] },
  {
    chartWidth: 240,
    labelWidth: 40,
    hiddenLabels: ['Feb', 'Mar', 'May', 'Jun', 'Aug', 'Sep', 'Nov', 'Dec'],
  },
  {
    chartWidth: 185,
    labelWidth: 40,
    hiddenLabels: ['Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Oct', 'Nov', 'Dec'],
  },
])(
  'fits $labelWidth px month labels into a $chartWidth px chart',
  ({ chartWidth, labelWidth, hiddenLabels }) => {
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ].map((label, index) => ({
      month: index + 1,
      label,
      count: 1234 - index,
      previousYearCount: 0,
      previousYearDelta: 1234 - index,
      averageCompletionDays: null,
    }));
    vi.mocked(useCompletionsByMonth).mockReturnValue({
      data: { generatedAt: '', year: new Date().getFullYear(), total: 14742, months },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as ReturnType<typeof useCompletionsByMonth>);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private onResize: ResizeObserverCallback) {}

        observe(target: Element) {
          const width = target.tagName === 'SPAN' ? labelWidth : chartWidth;
          this.onResize(
            [{ target, contentRect: { width, height: 220 } } as ResizeObserverEntry],
            this
          );
        }

        unobserve() {}

        disconnect() {}
      }
    );

    try {
      renderWithSizeBuckets([]);
      const chart = screen.getByRole('group', { name: /completion chart/i });
      const dots = chart.querySelectorAll('[data-chart-point-dot]');
      const targets = within(chart).getAllByRole('button');
      const labels = [...chart.parentElement!.nextElementSibling!.querySelectorAll('span')];
      let previousRight = 0;

      expect(labels).toHaveLength(12);
      expect(
        labels
          .filter(label => label.classList.contains('invisible'))
          .map(label => label.textContent)
      ).toEqual(hiddenLabels);
      expect(screen.getByRole('table').querySelectorAll('tbody tr')).toHaveLength(12);
      expect(targets).toHaveLength(12);
      targets.forEach((target, index) => {
        const center = Number(dots[index].getAttribute('cx'));
        const radius = Number(target.getAttribute('r'));
        const left = radius
          ? Number(target.getAttribute('cx')) - radius
          : Number(target.getAttribute('x'));
        const right = left + (radius ? radius * 2 : Number(target.getAttribute('width')));

        expect(left).toBeGreaterThanOrEqual(previousRight - 0.001);
        expect(left).toBeLessThan(center);
        expect(right).toBeGreaterThan(center);
        previousRight = right;
      });
    } finally {
      vi.unstubAllGlobals();
    }
  }
);
