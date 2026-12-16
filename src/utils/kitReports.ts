import { sessionDate } from '@/features/kit-time/session';
import type { ProjectsResponse, TimeEntriesResponse } from '@/types/pocketbase.types';
import { normalizeDateOnlyValue } from '@/utils/date/timezoneUtils';

export type KitReport = 'Spending' | 'Time logged';
export type Grouping = 'Companies' | 'Kits' | 'Months';
export type Purchase = Pick<
  ProjectsResponse,
  'id' | 'title' | 'company' | 'date_purchased' | 'currency' | 'total_paid' | 'total_paid_has_value'
> & { expand?: { company?: { name: string } } };
export type Session = Pick<
  TimeEntriesResponse,
  'id' | 'project' | 'minutes' | 'started_at' | 'ended_at'
> & { expand?: { project?: { title: string } } };

type Row = {
  id: string;
  kit: string;
  title: string;
  company: string;
  companyName: string;
  date: string;
  currency: string;
  amount: number | null;
};

export function purchaseRow(p: Purchase): Row {
  return {
    id: p.id,
    kit: p.id,
    title: p.title,
    company: p.company,
    companyName: p.expand?.company?.name || 'Unknown company',
    date: normalizeDateOnlyValue(p.date_purchased),
    currency: p.currency || '',
    amount: p.total_paid_has_value ? p.total_paid : null,
  };
}

export function timeRow(entry: Session, zone: string): Row[] {
  if (entry.started_at && !entry.ended_at) return [];
  return [
    {
      id: entry.id,
      kit: entry.project,
      title: entry.expand?.project?.title || 'Unknown kit',
      company: '',
      companyName: '',
      date: sessionDate(entry, zone),
      currency: '',
      amount: entry.minutes,
    },
  ];
}

function total(rows: Row[]) {
  return rows.some(row => row.amount !== null)
    ? rows.reduce((sum, row) => sum + (row.amount ?? 0), 0)
    : null;
}

export function summaries(rows: Row[], period: number | 'all', group: Grouping) {
  const currencies = new Map<string, Row[]>();
  for (const row of rows) {
    if (period !== 'all' && !row.date.startsWith(period + '-')) continue;
    const items = currencies.get(row.currency) ?? [];
    items.push(row);
    currencies.set(row.currency, items);
  }
  return Array.from(currencies, ([currency, items]) => {
    const groups = new Map<string, Row[]>();
    for (const row of items) {
      const key =
        group === 'Companies' ? row.company : group === 'Kits' ? row.kit : row.date.slice(0, 7);
      const entries = groups.get(key) ?? [];
      entries.push(row);
      groups.set(key, entries);
    }
    return {
      currency,
      total: total(items),
      count: items.length,
      recorded: items.filter(row => row.amount !== null).length,
      groups: Array.from(groups, ([key, entries]) => ({ key, entries, total: total(entries) })),
    };
  });
}
