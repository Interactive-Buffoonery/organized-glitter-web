import { KitReportView } from '@/components/stats/KitReportView';
import { betaFeature } from '@/lib/releaseFeatures';
import type { KitReport } from '@/utils/kitReports';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import {
  CompletionChart,
  DefinitionTerm,
  FinishList,
  FinishListSkeleton,
  StatsDatumList,
  StatsDisclosure,
  StatsEmptyState,
  StatsInlineRetry,
  StatsLegend,
  StatsRankList,
  StatsRegionSkeleton,
  StatsScopeControl,
  StatsSelect,
  type CompletionColumn,
  type CraftScope,
  type StatsDatum,
} from '@/components/stats/StatsPrimitives';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppReady } from '@/hooks/useAppReady';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import {
  useCollectionStats,
  useColoringCollectionStats,
  useColoringCompletionTimeStats,
  useColoringCompletionsByMonth,
  useColoringCompletionsYearly,
  useColoringStatsSummary,
  useCompletedKitsInMonth,
  useCompletedPagesInMonth,
  useCompletionTimeStats,
  useCompletionsByMonth,
  useCompletionsYearly,
  useStatsSummary,
} from '@/hooks/queries/useStats';
import type {
  CollectionStatsResponse,
  ColoringCollectionStatsResponse,
  CompletionsByMonthResponse,
  CompletionsYearlyResponse,
  StatsMonthFinish,
  StatsTopListGroup,
  StatsTopListItem,
} from '@/types/stats';
import {
  normalizeTopListGroup,
  readableCounts,
  type CraftCounts,
  type CraftVisibility,
} from '@/utils/stats';
import { cn, formatStatsDays, formatStatsNumber } from '@/lib/utils';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const HEADING = 'text-foreground text-[17px] leading-[1.3] font-[650] tracking-[-0.25px]';
const SUBHEADING = 'text-foreground text-base leading-[1.3] font-[650] tracking-[-0.25px]';
const SECTION_RULE = 'border-border border-t pt-[22px] min-[761px]:pt-5';
const GROUP_SELECT = 'text-link pl-0 text-sm font-semibold';

type Period = number | 'all';
type DiamondGroupKey = 'companies' | 'artists' | 'drillShapes' | 'sizes' | 'tags';
type ColoringGroupKey = 'mediums' | 'publishers' | 'illustrators' | 'tags';

const DIAMOND_GROUP_OPTIONS: readonly { value: DiamondGroupKey; label: string }[] = [
  { value: 'companies', label: 'Companies' },
  { value: 'artists', label: 'Artists' },
  { value: 'drillShapes', label: 'Drill shapes' },
  { value: 'sizes', label: 'Sizes' },
  { value: 'tags', label: 'Tags' },
];

const COLORING_GROUP_OPTIONS: readonly { value: ColoringGroupKey; label: string }[] = [
  { value: 'mediums', label: 'Mediums' },
  { value: 'publishers', label: 'Publishers' },
  { value: 'illustrators', label: 'Illustrators' },
  { value: 'tags', label: 'Tags' },
];

interface QueryState<T> {
  data?: T;
  isLoading: boolean;
  isError: boolean;
  refetch: () => unknown;
}

function retryAll(queries: readonly QueryState<unknown>[]) {
  queries.forEach(query => {
    void query.refetch();
  });
}

function activeQueries<T extends QueryState<unknown>>(entries: readonly [boolean, T][]): T[] {
  return entries.filter(([isActive]) => isActive).map(([, query]) => query);
}

function getFallbackScope(
  scope: CraftScope,
  canUseDiamond: boolean,
  canUseColoring: boolean
): CraftScope {
  if (scope === 'all' && canUseDiamond && canUseColoring) return 'all';
  if (scope === 'diamond' && canUseDiamond) return 'diamond';
  if (scope === 'coloring' && canUseColoring) return 'coloring';
  if (canUseDiamond && canUseColoring) return 'all';
  if (canUseDiamond) return 'diamond';
  if (canUseColoring) return 'coloring';
  return 'all';
}

function shownTotal(counts: CraftCounts, show: CraftVisibility): number {
  return (show.diamond ? counts.diamond : 0) + (show.coloring ? counts.coloring : 0);
}

function monthCountsFor(
  diamond: CompletionsByMonthResponse | undefined,
  coloring: CompletionsByMonthResponse | undefined,
  field: 'count' | 'previousYearCount'
): CraftCounts[] {
  return MONTH_NAMES.map((_, index) => ({
    diamond: diamond?.months.find(month => month.month === index + 1)?.[field] ?? 0,
    coloring: coloring?.months.find(month => month.month === index + 1)?.[field] ?? 0,
  }));
}

function yearCountsFor(
  diamond: CompletionsYearlyResponse | undefined,
  coloring: CompletionsYearlyResponse | undefined
): Map<number, CraftCounts> {
  const years = new Map<number, CraftCounts>();
  const entry = (year: number) => {
    const counts = years.get(year) ?? { diamond: 0, coloring: 0 };
    years.set(year, counts);
    return counts;
  };
  diamond?.years.forEach(year => {
    entry(year.year).diamond = year.count;
  });
  coloring?.years.forEach(year => {
    entry(year.year).coloring = year.count;
  });
  return years;
}

function defaultMonthFor(
  monthCounts: readonly CraftCounts[],
  show: CraftVisibility,
  year: number,
  today: Date
): number {
  for (let month = 12; month >= 1; month -= 1) {
    if (shownTotal(monthCounts[month - 1], show) > 0) return month;
  }
  return year === today.getFullYear() ? today.getMonth() + 1 : 12;
}

function sortFinishes(finishes: readonly StatsMonthFinish[]): StatsMonthFinish[] {
  return [...finishes].sort(
    (a, b) => b.completedOn.localeCompare(a.completedOn) || a.title.localeCompare(b.title)
  );
}

function listGroup(
  group: StatsTopListGroup | undefined,
  items: readonly StatsTopListItem[] | undefined
): StatsTopListGroup {
  return (
    group ??
    normalizeTopListGroup(items ?? [], items?.reduce((sum, item) => sum + item.count, 0) ?? 0)
  );
}

function splitGroup(items: readonly { key: string; label: string; count: number }[]) {
  return normalizeTopListGroup(
    items.map(item => ({ id: item.key, label: item.label, count: item.count })),
    items.reduce((sum, item) => sum + item.count, 0)
  );
}

function diamondGroup(
  collection: CollectionStatsResponse | undefined,
  key: DiamondGroupKey
): StatsTopListGroup {
  switch (key) {
    case 'companies':
      return listGroup(collection?.topCompaniesGroup, collection?.topCompanies);
    case 'artists':
      return listGroup(collection?.topArtistsGroup, collection?.topArtists);
    case 'drillShapes':
      return splitGroup(collection?.drillShapeSplit ?? []);
    case 'sizes':
      return splitGroup(collection?.sizeBuckets ?? []);
    case 'tags':
      return listGroup(collection?.topTagsGroup, collection?.topTags);
  }
}

function coloringGroup(
  collection: ColoringCollectionStatsResponse | undefined,
  key: ColoringGroupKey
): StatsTopListGroup {
  switch (key) {
    case 'mediums':
      return listGroup(collection?.topMediumsGroup, collection?.topMediums);
    case 'publishers':
      return listGroup(collection?.topPublishersGroup, collection?.topPublishers);
    case 'illustrators':
      return listGroup(collection?.topIllustratorsGroup, collection?.topIllustrators);
    case 'tags':
      return listGroup(collection?.topTagsGroup, collection?.topTags);
  }
}

function countRow(key: string, term: ReactNode, value: number | undefined): StatsDatum {
  return { key, term, value: formatStatsNumber(value) };
}

function QueryRegion({
  query,
  errorTitle,
  children,
}: {
  query: QueryState<unknown>;
  errorTitle: string;
  children: ReactNode;
}) {
  if (query.isError) {
    return (
      <StatsInlineRetry className="mt-2" title={errorTitle} onRetry={() => retryAll([query])} />
    );
  }
  if (query.isLoading) return <Skeleton className="mt-2 h-40 w-full rounded-xl" />;
  return children;
}

function ByCraft({
  show,
  diamond,
  coloring,
}: {
  show: CraftVisibility;
  diamond: ReactNode;
  coloring: ReactNode;
}) {
  return (
    <div
      className={cn(
        show.diamond &&
          show.coloring &&
          'grid grid-cols-2 gap-12 max-[1023px]:gap-[30px] max-[760px]:grid-cols-1 max-[760px]:gap-[22px]'
      )}
    >
      {show.diamond ? <section>{diamond}</section> : null}
      {show.coloring ? <section>{coloring}</section> : null}
    </div>
  );
}

function useLibraryGroups() {
  const [diamondGroupKey, setDiamondGroupKey] = useState<DiamondGroupKey>('companies');
  const [coloringGroupKey, setColoringGroupKey] = useState<ColoringGroupKey>('mediums');
  return { diamondGroupKey, setDiamondGroupKey, coloringGroupKey, setColoringGroupKey };
}

function LibraryDetails({
  show,
  currentYear,
  collection,
  groups,
}: {
  show: CraftVisibility;
  currentYear: number;
  collection: boolean;
  groups: ReturnType<typeof useLibraryGroups>;
}) {
  const { diamondGroupKey, setDiamondGroupKey, coloringGroupKey, setColoringGroupKey } = groups;
  const diamondSummary = useStatsSummary(currentYear, { enabled: show.diamond });
  const coloringSummary = useColoringStatsSummary(currentYear, { enabled: show.coloring });
  const diamondTimes = useCompletionTimeStats({ enabled: show.diamond });
  const coloringTimes = useColoringCompletionTimeStats({ enabled: show.coloring });
  const diamondCollection = useCollectionStats({ enabled: show.diamond });
  const coloringCollection = useColoringCollectionStats({ enabled: show.coloring });
  const kits = diamondSummary.data;
  const books = coloringSummary.data;

  const library = (
    <ByCraft
      show={show}
      diamond={
        <>
          <h3 className={SUBHEADING}>Diamond paintings</h3>
          <QueryRegion query={diamondSummary} errorTitle="Diamond library did not load">
            <StatsDatumList
              rows={[
                countRow('total', 'Total kits', kits?.metrics.totalKits),
                countRow('stash', 'In stash', kits?.statusBreakdown.stash),
                countRow(
                  'kitted',
                  <DefinitionTerm definition="Drills sorted and ready to start.">
                    Kitted up
                  </DefinitionTerm>,
                  kits?.statusBreakdown.kitted
                ),
                countRow('progress', 'In progress', kits?.statusBreakdown.progress),
                countRow('onhold', 'On hold', kits?.statusBreakdown.onhold),
                countRow('completed', 'Completed', kits?.statusBreakdown.completed),
                countRow('purchased', 'Purchased', kits?.statusBreakdown.purchased),
                countRow('wishlist', 'Wishlist', kits?.statusBreakdown.wishlist),
                countRow('archived', 'Archived', kits?.statusBreakdown.archived),
                countRow('destashed', 'Destashed', kits?.statusBreakdown.destashed),
              ]}
            />
          </QueryRegion>
        </>
      }
      coloring={
        <>
          <h3 className={SUBHEADING}>Coloring</h3>
          <QueryRegion query={coloringSummary} errorTitle="Coloring library did not load">
            <StatsDatumList
              rows={[
                countRow('total', 'Total books', books?.metrics.totalBooks),
                countRow('stash', 'In library', books?.bookStatusBreakdown.in_stash),
                countRow('progress', 'In progress', books?.bookStatusBreakdown.in_progress),
                countRow('completed', 'Completed', books?.bookStatusBreakdown.completed),
                countRow('purchased', 'Purchased', books?.bookStatusBreakdown.purchased),
                countRow('wishlist', 'Wishlist', books?.bookStatusBreakdown.wishlist),
                countRow('archived', 'Archived', books?.bookStatusBreakdown.archived),
                countRow('destashed', 'Destashed', books?.bookStatusBreakdown.destashed),
                countRow('pages', 'Active pages', books?.metrics.activePages),
              ]}
            />
          </QueryRegion>
        </>
      }
    />
  );
  const averages = (
    <ByCraft
      show={show}
      diamond={
        <>
          <h3 className={SUBHEADING}>Diamond paintings</h3>
          <QueryRegion query={diamondTimes} errorTitle="Diamond averages did not load">
            <StatsDatumList
              rows={[
                {
                  key: 'stash',
                  term: 'Time in stash',
                  value: formatStatsDays(diamondTimes.data?.averageStashDwellDays),
                },
                {
                  key: 'start',
                  term: 'Purchase to start',
                  value: formatStatsDays(diamondTimes.data?.averageTimeToStartDays),
                },
                {
                  key: 'finish',
                  term: 'Start to finish',
                  value: formatStatsDays(diamondTimes.data?.averageCompletionDays),
                },
              ]}
            />
          </QueryRegion>
        </>
      }
      coloring={
        <>
          <h3 className={SUBHEADING}>Coloring</h3>
          <QueryRegion query={coloringTimes} errorTitle="Coloring averages did not load">
            <StatsDatumList
              rows={[
                {
                  key: 'dwell',
                  term: 'Time before the first page',
                  value: formatStatsDays(coloringTimes.data?.averageBookDwellDays),
                },
                {
                  key: 'page',
                  term: 'Time to finish a page',
                  value: formatStatsDays(coloringTimes.data?.averagePageCompletionDays),
                },
              ]}
            />
          </QueryRegion>
        </>
      }
    />
  );
  const breakdown = (
    <ByCraft
      show={show}
      diamond={
        <>
          <div className="flex items-center justify-between gap-3">
            <h3 className={SUBHEADING}>Diamond paintings</h3>
            <StatsSelect
              label="Group Diamond paintings by"
              value={diamondGroupKey}
              options={DIAMOND_GROUP_OPTIONS}
              onValueChange={setDiamondGroupKey}
              className={GROUP_SELECT}
            />
          </div>
          <QueryRegion
            query={diamondCollection}
            errorTitle="Diamond collection breakdown did not load"
          >
            <StatsRankList
              craft="diamond"
              group={diamondGroup(diamondCollection.data, diamondGroupKey)}
            />
          </QueryRegion>
        </>
      }
      coloring={
        <>
          <div className="flex items-center justify-between gap-3">
            <h3 className={SUBHEADING}>Coloring</h3>
            <StatsSelect
              label="Group Coloring by"
              value={coloringGroupKey}
              options={COLORING_GROUP_OPTIONS}
              onValueChange={setColoringGroupKey}
              className={GROUP_SELECT}
            />
          </div>
          <QueryRegion
            query={coloringCollection}
            errorTitle="Coloring collection breakdown did not load"
          >
            <StatsRankList
              craft="coloring"
              group={coloringGroup(coloringCollection.data, coloringGroupKey)}
            />
          </QueryRegion>
        </>
      }
    />
  );
  if (collection)
    return (
      <>
        {breakdown}
        <div className={cn(SECTION_RULE, 'mt-6')}>{library}</div>
        <div className={cn(SECTION_RULE, 'mt-6')}>
          <h2 className={cn(HEADING, 'mb-4')}>All-time averages</h2>
          {averages}
        </div>
        <CollectionYears show={show} year={currentYear} />
      </>
    );
  return (
    <div className="mt-6">
      <StatsDisclosure title="Library now">{library}</StatsDisclosure>
      <StatsDisclosure title="All-time averages">{averages}</StatsDisclosure>
      <StatsDisclosure title="Collection breakdown">{breakdown}</StatsDisclosure>
    </div>
  );
}

function CollectionYears({ show, year }: { show: CraftVisibility; year: number }) {
  const yearly = useYearlyHistory(show, year, year);
  return (
    <section className={cn(SECTION_RULE, 'mt-6')}>
      <YearlyTotals yearly={yearly} show={show} />
    </section>
  );
}

function MonthlyFinishTable({
  year,
  show,
  diamond,
  coloring,
}: {
  year: number;
  show: CraftVisibility;
  diamond?: CompletionsByMonthResponse;
  coloring?: CompletionsByMonthResponse;
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>Monthly finishes in {year}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            {show.diamond && <th scope="col">Paintings</th>}
            {show.coloring && <th scope="col">Pages</th>}
            {show.diamond && <th scope="col">Average time per painting</th>}
            {show.coloring && <th scope="col">Average time per page</th>}
            {show.diamond && <th scope="col">Paintings in {year - 1}</th>}
            {show.coloring && <th scope="col">Pages in {year - 1}</th>}
          </tr>
        </thead>
        <tbody>
          {MONTH_NAMES.map((name, index) => {
            const kits = diamond?.months.find(m => m.month === index + 1);
            const pages = coloring?.months.find(m => m.month === index + 1);
            return (
              <tr key={name}>
                <th scope="row">{name}</th>
                {show.diamond && <td>{kits?.count ?? 0}</td>}
                {show.coloring && <td>{pages?.count ?? 0}</td>}
                {show.diamond && <td>{formatStatsDays(kits?.averageCompletionDays)}</td>}
                {show.coloring && <td>{formatStatsDays(pages?.averageCompletionDays)}</td>}
                {show.diamond && <td>{kits?.previousYearCount ?? 0}</td>}
                {show.coloring && <td>{pages?.previousYearCount ?? 0}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function MonthFinishes({
  year,
  month,
  show,
}: {
  year: number;
  month: number;
  show: CraftVisibility;
}) {
  const kitFinishes = useCompletedKitsInMonth(year, month, {
    enabled: show.diamond,
  });
  const pageFinishes = useCompletedPagesInMonth(year, month, {
    enabled: show.coloring,
  });

  const finishQueries = activeQueries<QueryState<StatsMonthFinish[]>>([
    [show.diamond, kitFinishes],
    [show.coloring, pageFinishes],
  ]);
  const finishes = sortFinishes(finishQueries.flatMap(query => query.data ?? []));
  if (finishQueries.some(query => query.isError))
    return (
      <StatsInlineRetry title="Finishes did not load" onRetry={() => retryAll(finishQueries)} />
    );
  if (finishQueries.some(query => query.isLoading)) return <FinishListSkeleton />;
  return <FinishList label={`${MONTH_NAMES[month - 1]} ${year} finishes`} finishes={finishes} />;
}

function completionSeries<T extends { total: number }>(
  show: CraftVisibility,
  diamond: QueryState<T>,
  coloring: QueryState<T>
) {
  const queries = activeQueries([
    [show.diamond, diamond],
    [show.coloring, coloring],
  ]);
  return {
    diamond: show.diamond ? diamond.data : undefined,
    coloring: show.coloring ? coloring.data : undefined,
    totals: { diamond: diamond.data?.total ?? 0, coloring: coloring.data?.total ?? 0 },
    isLoading: queries.some(query => query.isLoading),
    isError: queries.some(query => query.isError),
    ready: queries.every(query => query.data && !query.isError),
    retry: () => retryAll(queries),
  };
}

function useMonthlyHistory(
  show: CraftVisibility,
  period: Period,
  today: Date,
  chosenMonth: number | null
) {
  const isYear = period !== 'all';
  const year = isYear ? period : today.getFullYear();
  const diamond = useCompletionsByMonth(year, { enabled: show.diamond && isYear });
  const coloring = useColoringCompletionsByMonth(year, { enabled: show.coloring && isYear });
  const series = completionSeries(show, diamond, coloring);
  const counts = monthCountsFor(series.diamond, series.coloring, 'count');
  const month =
    isYear && series.ready ? (chosenMonth ?? defaultMonthFor(counts, show, year, today)) : null;
  const columns: CompletionColumn[] = MONTH_NAMES.map((name, index) => ({
    key: String(index + 1),
    label: name.slice(0, 3),
    name,
    counts: counts[index],
  }));
  return {
    ...series,
    columns,
    year,
    month,
    counts,
    previousCounts: monthCountsFor(series.diamond, series.coloring, 'previousYearCount'),
  };
}

function useYearlyHistory(show: CraftVisibility, currentYear: number, year: number) {
  const diamond = useCompletionsYearly({ enabled: show.diamond });
  const coloring = useColoringCompletionsYearly({ enabled: show.coloring });
  const series = completionSeries(show, diamond, coloring);
  const yearCounts = yearCountsFor(series.diamond, series.coloring);
  const countsForYear = (entryYear: number) =>
    yearCounts.get(entryYear) ?? { diamond: 0, coloring: 0 };
  const yearsWithFinishes = [...yearCounts.keys()]
    .filter(entryYear => shownTotal(countsForYear(entryYear), show) > 0)
    .sort((a, b) => b - a);
  const periodYears = [...new Set([currentYear, year, ...yearCounts.keys()])].sort((a, b) => b - a);
  const chartYears = yearsWithFinishes.length ? [...yearsWithFinishes].reverse() : [currentYear];

  const columns: CompletionColumn[] = chartYears.map(entryYear => ({
    key: String(entryYear),
    label: String(entryYear),
    name: String(entryYear),
    counts: countsForYear(entryYear),
  }));
  return { ...series, columns, periodYears, yearsWithFinishes, countsForYear };
}

function YearlyTotals({
  yearly,
  show,
}: {
  yearly: ReturnType<typeof useYearlyHistory>;
  show: CraftVisibility;
}) {
  return (
    <>
      <h2 className={HEADING}>By year</h2>
      {yearly.isError ? (
        <StatsInlineRetry
          className="mt-3"
          title="Yearly totals did not load"
          onRetry={yearly.retry}
        />
      ) : yearly.isLoading ? (
        <Skeleton className="mt-3 h-24 w-full rounded-xl" />
      ) : yearly.yearsWithFinishes.length === 0 ? (
        <p className="text-muted-foreground py-4 text-sm">No dated finishes yet.</p>
      ) : (
        <StatsDatumList
          rows={yearly.yearsWithFinishes.map(entryYear => ({
            key: String(entryYear),
            term: entryYear,
            value: readableCounts(yearly.countsForYear(entryYear), show),
          }))}
        />
      )}
    </>
  );
}

function MonthDetails({
  show,
  monthly,
  hasEarlierYear,
  children,
}: {
  show: CraftVisibility;
  monthly: ReturnType<typeof useMonthlyHistory>;
  hasEarlierYear: boolean;
  children: ReactNode;
}) {
  const { year, month, counts, previousCounts } = monthly;
  const monthName = month === null ? null : MONTH_NAMES[month - 1];

  return (
    <>
      {monthly.ready && (
        <MonthlyFinishTable
          year={year}
          show={show}
          diamond={monthly.diamond}
          coloring={monthly.coloring}
        />
      )}
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-[52px] max-[1023px]:gap-[30px] max-[760px]:grid-cols-1 max-[760px]:gap-[22px]">
        <section className={SECTION_RULE}>
          {month === null ? (
            <FinishListSkeleton />
          ) : (
            <>
              <h2 className={HEADING}>
                {monthName} {year}
              </h2>
              <p className="text-muted-foreground mt-1 mb-2.5 text-sm">
                {readableCounts(counts[month - 1], show)}
              </p>
              <MonthFinishes year={year} month={month} show={show} />
            </>
          )}
        </section>
        <aside className={SECTION_RULE}>
          {hasEarlierYear && month !== null ? (
            <>
              <h2 className={HEADING}>In {monthName}</h2>
              <StatsDatumList
                rows={[
                  {
                    key: 'current',
                    term: year,
                    value: readableCounts(counts[month - 1], show),
                  },
                  {
                    key: 'previous',
                    term: year - 1,
                    value: readableCounts(previousCounts[month - 1], show),
                  },
                ]}
              />
              <div className="border-border mt-6 mb-[22px] border-t min-[761px]:mb-5" />
            </>
          ) : null}
          {children}
        </aside>
      </div>
    </>
  );
}

function CompletionHistory({
  show,
  today,
  children,
}: {
  show: CraftVisibility;
  today: Date;
  children: ReactNode;
}) {
  const currentYear = today.getFullYear();
  const [period, setPeriod] = useState<Period>(currentYear);
  const [chosenMonth, setChosenMonth] = useState<number | null>(null);
  const periodSelect = useRef<HTMLSelectElement>(null);
  const isYear = period !== 'all';
  const monthly = useMonthlyHistory(show, period, today, chosenMonth);
  const yearly = useYearlyHistory(show, currentYear, monthly.year);
  const summary = useColoringStatsSummary(currentYear, { enabled: show.coloring && !isYear });
  const chart = isYear ? monthly : yearly;
  const missingColoringTotal = !isYear && show.coloring && !summary.data;
  const totals =
    !isYear && show.coloring && summary.data
      ? { ...chart.totals, coloring: summary.data.pageStatusBreakdown.completed }
      : chart.totals;

  const changePeriod = (next: Period) => {
    setPeriod(next);
    setChosenMonth(null);
  };

  const selectChartColumn = (key: string) => {
    if (isYear) {
      setChosenMonth(Number(key));
      return;
    }
    changePeriod(Number(key));
    periodSelect.current?.focus();
  };

  const byYear = <YearlyTotals yearly={yearly} show={show} />;

  const reports: ('Completed' | KitReport)[] = ['Completed'];
  if (show.diamond && betaFeature('og-kit-details')) reports.push('Spending');
  if (show.diamond && betaFeature('og-kit-time')) reports.push('Time logged');
  const [selected, setReport] = useState<KitReport | 'Completed'>('Completed');
  const report = reports.includes(selected) ? selected : 'Completed';
  if (report !== selected) setReport(report);
  const restoreFocus = useRef(false);
  const header = (extraYears: number[]) => (
    <div className="mb-[18px] flex items-center justify-between gap-3 max-[575px]:mb-2.5">
      {reports.length === 1 ? (
        <h2 className={HEADING}>Completed</h2>
      ) : (
        <StatsSelect
          label="Stats report"
          className={cn(HEADING, 'pl-0 text-left')}
          value={report}
          options={reports.map(value => ({ label: value, value }))}
          ref={element => {
            if (element && restoreFocus.current) {
              element.focus({ preventScroll: true });
              restoreFocus.current = false;
            }
          }}
          onValueChange={value => {
            restoreFocus.current = true;
            setReport(value);
          }}
        />
      )}
      <StatsSelect
        ref={periodSelect}
        label={report === 'Completed' ? 'Completion period' : 'Report period'}
        value={String(period)}
        options={[
          ...Array.from(new Set([...yearly.periodYears, ...extraYears]))
            .sort((a, b) => b - a)
            .map(entryYear => ({
              value: String(entryYear),
              label: String(entryYear),
            })),
          { value: 'all', label: 'All time' },
        ]}
        onValueChange={value => changePeriod(value === 'all' ? 'all' : Number(value))}
      />
    </div>
  );
  if (report !== 'Completed')
    return <KitReportView key={report} report={report} period={period} header={header} />;
  return (
    <>
      {header([])}
      {!chart.isError && (
        <StatsLegend
          counts={totals}
          show={missingColoringTotal ? { ...show, coloring: false } : show}
          isLoading={chart.isLoading || (missingColoringTotal && summary.isPending)}
        />
      )}
      {!chart.isError && missingColoringTotal && summary.isError && (
        <StatsInlineRetry
          className="mt-2"
          title="Coloring total unavailable"
          onRetry={() => void summary.refetch()}
        />
      )}

      {chart.isError ? (
        <StatsInlineRetry
          className="my-7"
          title="Completion chart did not load"
          description="The rest of your stats stay visible while the chart retries."
          onRetry={() => {
            chart.retry();
            if (missingColoringTotal && summary.isError) void summary.refetch();
          }}
        />
      ) : chart.isLoading ? (
        <Skeleton className="my-7 h-[196px] w-full rounded-xl max-[575px]:h-[242px]" />
      ) : (
        <CompletionChart
          label={isYear ? 'Completions by month' : 'Completions by year'}
          columns={chart.columns}
          show={show}
          selectedKey={monthly.month === null ? undefined : String(monthly.month)}
          splitOnNarrowScreen={isYear}
          onSelect={selectChartColumn}
        />
      )}

      {isYear && !chart.isError ? (
        <MonthDetails
          show={show}
          monthly={monthly}
          hasEarlierYear={yearly.yearsWithFinishes.some(entryYear => entryYear < monthly.year)}
        >
          {byYear}
        </MonthDetails>
      ) : (
        <section className={SECTION_RULE}>{byYear}</section>
      )}
      {children}
    </>
  );
}

export default function Stats() {
  useAppReady();
  const { user } = useAuth();
  const {
    diamond_painting: canUseDiamond,
    coloring_books: canUseColoring,
    isLoading: verticalsLoading,
  } = useEnabledVerticals(user?.id);
  const today = new Date();
  const currentYear = today.getFullYear();
  const groups = useLibraryGroups();
  const [view, setView] = useState<'Year' | 'Collection'>('Year');
  const [scope, setScope] = useState<CraftScope>('all');
  const visibleScope = getFallbackScope(scope, canUseDiamond, canUseColoring);

  useEffect(() => {
    if (!verticalsLoading) {
      setScope(previous => getFallbackScope(previous, canUseDiamond, canUseColoring));
    }
  }, [canUseColoring, canUseDiamond, verticalsLoading]);

  const show: CraftVisibility = {
    diamond:
      !verticalsLoading && canUseDiamond && (visibleScope === 'all' || visibleScope === 'diamond'),
    coloring:
      !verticalsLoading &&
      canUseColoring &&
      (visibleScope === 'all' || visibleScope === 'coloring'),
  };
  const library = (
    <LibraryDetails
      groups={groups}
      collection={view === 'Collection'}
      show={show}
      currentYear={currentYear}
    />
  );
  return (
    <MainLayout currentPage="Stats">
      <div className="container mx-auto max-w-[1040px] px-4 py-6 md:px-8">
        <header className="mb-[26px] flex flex-wrap items-center justify-between gap-4 max-[760px]:mb-[18px] max-[575px]:gap-3 min-[576px]:max-[640px]:gap-2">
          <div className="flex items-center gap-6 max-[800px]:w-full max-[800px]:justify-between">
            <h1 className="text-foreground font-handwritten text-3xl leading-tight tracking-tight md:text-4xl">
              Stats
            </h1>
            <div role="group" aria-label="Stats view" className="flex gap-[18px]">
              {(['Year', 'Collection'] as const).map(label => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={view === label}
                  onClick={() => setView(label)}
                  className="text-muted-foreground aria-pressed:text-link aria-pressed:border-primary min-h-11 border-b-2 border-transparent font-semibold"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {verticalsLoading ? (
            <Skeleton className="h-11 w-full min-[576px]:w-[360px]" />
          ) : canUseDiamond || canUseColoring ? (
            <StatsScopeControl
              value={visibleScope}
              onValueChange={setScope}
              canUseDiamond={canUseDiamond}
              canUseColoring={canUseColoring}
            />
          ) : null}
        </header>

        {verticalsLoading ? (
          <StatsRegionSkeleton />
        ) : !canUseDiamond && !canUseColoring ? (
          <StatsEmptyState
            title="No craft verticals are enabled"
            description="Enable diamond painting or coloring in settings to see stats here."
          />
        ) : view === 'Year' ? (
          <CompletionHistory show={show} today={today}>
            {library}
          </CompletionHistory>
        ) : (
          library
        )}
      </div>
    </MainLayout>
  );
}
