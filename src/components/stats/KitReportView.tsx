import { useState, type ReactNode } from 'react';
import { useKitReport } from '@/hooks/queries/useStats';
import { durationText } from '@/features/kit-time/session';
import { summaries, type Grouping, type KitReport } from '@/utils/kitReports';
import { Skeleton } from '@/components/ui/skeleton';
import { StatsDisclosure, StatsInlineRetry, StatsSelect } from './StatsPrimitives';

const monthFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const dayFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export function KitReportView({
  report,
  period,
  header,
}: {
  report: KitReport;
  period: number | 'all';
  header: (years: number[]) => ReactNode;
}) {
  const spending = report === 'Spending';
  const [group, setGroup] = useState<Grouping>(spending ? 'Companies' : 'Kits');
  const query = useKitReport(report);
  const rows = query.data ?? [];
  const years = Array.from(
    new Set(rows.filter(row => row.date).map(row => Number(row.date.slice(0, 4))))
  );
  const choices: Grouping[] = spending ? ['Companies', 'Kits', 'Months'] : ['Kits', 'Months'];
  const reports = summaries(rows, period, group);
  const title = spending ? 'Kit spending' : 'Time logged on kits';
  return (
    <>
      {header(years)}
      {query.isError ? (
        <StatsInlineRetry
          title={title + ' could not load'}
          description="Try loading this report again."
          onRetry={() => void query.refetch()}
        />
      ) : query.isPending ? (
        <Skeleton className="h-32" />
      ) : !reports.length ? (
        <p className="text-muted-foreground py-4">
          {spending ? 'No kit purchases' : 'No kit time logged'}{' '}
          {period === 'all' ? 'yet' : 'in ' + period}.
        </p>
      ) : (
        reports.map(({ currency, total, count, recorded, groups }, index) => {
          const formatter = new Intl.NumberFormat(
            'en-US',
            currency && /^[A-Z]{3}$/.test(currency)
              ? { style: 'currency', currency, currencyDisplay: 'code' }
              : { maximumFractionDigits: 2 }
          );
          const format = (amount: number | null) =>
            amount === null
              ? 'Not recorded'
              : spending
                ? formatter.format(amount)
                : durationText(amount);
          return (
            <section className="mb-6" key={currency} aria-label={title}>
              <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                <h3 className="font-semibold tabular-nums">
                  {format(total)}{' '}
                  <span className="text-muted-foreground text-sm font-normal">on kits</span>
                </h3>
                {index === 0 && (
                  <StatsSelect
                    label={'Group ' + title + ' by'}
                    value={group}
                    options={choices.map(value => ({ value, label: value }))}
                    onValueChange={setGroup}
                  />
                )}
              </div>
              {spending && !currency && (
                <p className="text-muted-foreground pb-2 text-sm">Currency not recorded</p>
              )}
              {groups.map(({ key, entries, total }) => (
                <StatsDisclosure
                  key={group + key}
                  title={
                    <>
                      <span className="wrap-anywhere">
                        {group === 'Companies'
                          ? entries[0].companyName
                          : group === 'Kits'
                            ? entries[0].title
                            : key
                              ? monthFormat.format(new Date(key + '-01'))
                              : 'No date'}
                      </span>
                      <span className="ml-auto shrink-0 tabular-nums">{format(total)}</span>
                    </>
                  }
                >
                  <ul className="mb-3 pl-4 text-sm">
                    {entries.map(row => (
                      <li className="flex justify-between gap-2 py-1.5" key={row.id}>
                        <span className="wrap-anywhere">
                          {group !== 'Kits' && <span className="block">{row.title}</span>}
                          {row.date ? dayFormat.format(new Date(row.date)) : 'No date'}
                        </span>
                        <span className="shrink-0 tabular-nums">{format(row.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </StatsDisclosure>
              ))}
              {spending && recorded < count && (
                <p className="text-muted-foreground mt-2 text-sm">
                  Total paid recorded for {recorded} of {count}{' '}
                  {count === 1 ? 'purchase' : 'purchases'}.
                </p>
              )}
            </section>
          );
        })
      )}
    </>
  );
}
