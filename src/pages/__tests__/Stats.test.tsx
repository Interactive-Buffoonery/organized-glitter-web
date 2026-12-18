import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useColoringCompletionsByMonth,
  useCompletedKitsInMonth,
  useCompletedPagesInMonth,
  useCompletionsByMonth,
} from '@/hooks/queries/useStats';
import type { CompletionsByMonthResponse, StatsMonthFinish } from '@/types/stats';
import Stats from '../Stats';

vi.mock('@/components/layout/MainLayout', () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/hooks/useAppReady', () => ({ useAppReady: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/hooks/useEnabledVerticals', () => ({
  useEnabledVerticals: () => ({ diamond_painting: true, coloring_books: true, isLoading: false }),
}));
vi.mock('@/hooks/queries/useStats', () => {
  const emptyQuery = () => ({ isLoading: false, isError: false, refetch: vi.fn() });
  return {
    useStatsSummary: emptyQuery,
    useCompletionsByMonth: vi.fn(emptyQuery),
    useCompletionsYearly: emptyQuery,
    useCompletionTimeStats: emptyQuery,
    useCollectionStats: emptyQuery,
    useColoringStatsSummary: emptyQuery,
    useColoringCompletionsByMonth: vi.fn(emptyQuery),
    useColoringCompletionsYearly: emptyQuery,
    useColoringCompletionTimeStats: emptyQuery,
    useColoringCollectionStats: emptyQuery,
    useCompletedKitsInMonth: vi.fn(emptyQuery),
    useCompletedPagesInMonth: vi.fn(emptyQuery),
  };
});

const MONTH_LABELS = [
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
];

function query<T>(data: T) {
  return { data, isLoading: false, isError: false, refetch: vi.fn() };
}

function monthly(counts: Record<number, number>): CompletionsByMonthResponse {
  return {
    generatedAt: '',
    year: 2026,
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
    months: MONTH_LABELS.map((label, index) => ({
      month: index + 1,
      label,
      count: counts[index + 1] ?? 0,
      previousYearCount: 0,
      previousYearDelta: 0,
      averageCompletionDays: index === 2 ? 25 : null,
    })),
  };
}

const finishesByMonth: Record<number, StatsMonthFinish[]> = {
  3: [
    {
      id: 'kit-winter',
      craft: 'diamond',
      title: 'Winter Light',
      detail: '40 × 50 cm · Round drills',
      startedOn: '2026-02-20',
      completedOn: '2026-03-17',
      imageUrl: null,
    },
  ],
  10: [
    {
      id: 'page-iris',
      craft: 'coloring',
      title: 'Iris',
      detail: 'Botanicum · Colored pencil',
      startedOn: '2026-10-22',
      completedOn: '2026-10-22',
      imageUrl: null,
    },
    {
      id: 'kit-harbor',
      craft: 'diamond',
      title: 'Harbor at Dusk',
      detail: '30 × 40 cm · Square drills',
      startedOn: '2026-10-03',
      completedOn: '2026-10-26',
      imageUrl: null,
    },
  ],
};

function finishesFor(craft: StatsMonthFinish['craft']) {
  return (_year: number, month: number) =>
    query((finishesByMonth[month] ?? []).filter(finish => finish.craft === craft)) as never;
}

function renderStats() {
  vi.mocked(useCompletionsByMonth).mockReturnValue(query(monthly({ 3: 1, 10: 2 })) as never);
  vi.mocked(useColoringCompletionsByMonth).mockReturnValue(
    query(monthly({ 4: 1, 10: 3 })) as never
  );
  vi.mocked(useCompletedKitsInMonth).mockImplementation(finishesFor('diamond'));
  vi.mocked(useCompletedPagesInMonth).mockImplementation(finishesFor('coloring'));
  render(<Stats />);
}

function finishRows(heading: string) {
  return within(screen.getByRole('list', { name: `${heading} finishes` })).getAllByRole('listitem');
}

describe('Stats year view', () => {
  beforeEach(() => {
    // The page defaults to the current year, so the clock is the seam.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 11));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on the latest month with finishes and lists both crafts newest first', () => {
    renderStats();

    expect(
      screen
        .getByRole('button', { name: 'October · 2 paintings · 3 pages' })
        .getAttribute('aria-pressed')
    ).toBe('true');
    const rows = finishRows('October 2026');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toMatch(
      /Harbor at Dusk.*30 × 40 cm · Square drills.*Oct 26.*23 days/
    );
    expect(rows[1].textContent).toMatch(/Iris.*Botanicum · Colored pencil.*Oct 22.*Same day/);
  });

  it('keeps each craft grouping when returning to Collection', async () => {
    const user = userEvent.setup();
    renderStats();
    const collection = screen.getByRole('button', { name: 'Collection' });
    const diamond = () => screen.getByLabelText('Group Diamond paintings by');
    const coloring = () => screen.getByLabelText('Group Coloring by');

    await user.click(collection);
    await user.selectOptions(diamond(), 'tags');
    await user.selectOptions(coloring(), 'illustrators');
    await user.click(screen.getByRole('button', { name: 'Year' }));
    await user.click(collection);

    expect(diamond()).toHaveValue('tags');
    expect(coloring()).toHaveValue('illustrators');
  });

  it('shows the finishes for a month chosen in the chart', async () => {
    const user = userEvent.setup();
    renderStats();

    await user.click(screen.getByRole('button', { name: 'March · 1 painting · 0 pages' }));

    expect(
      screen
        .getByRole('button', { name: 'March · 1 painting · 0 pages' })
        .getAttribute('aria-pressed')
    ).toBe('true');
    const table = screen.getByRole('table', { name: 'Monthly finishes in 2026' });
    expect(within(table).getByRole('row', { name: /March 1 0 25 days/ })).toBeInTheDocument();
    const rows = finishRows('March 2026');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toMatch(/Winter Light.*Mar 17.*25 days/);
  });

  it('counts and lists only diamond paintings in the diamond scope', async () => {
    const user = userEvent.setup();
    renderStats();

    await user.click(screen.getByRole('button', { name: 'Diamond paintings' }));

    expect(
      screen.getByRole('button', { name: 'October · 2 paintings' }).getAttribute('aria-pressed')
    ).toBe('true');
    const rows = finishRows('October 2026');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toMatch(/Harbor at Dusk/);
  });
});
