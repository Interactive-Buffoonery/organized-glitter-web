import { formatStatsNumber } from '@/lib/utils';
import type { StatsTopListGroup, StatsTopListItem } from '@/types/stats';
import { countUnit } from '@/utils/countUnit';

export interface CraftCounts {
  diamond: number;
  coloring: number;
}

export interface CraftVisibility {
  diamond: boolean;
  coloring: boolean;
}

export function readableCounts(
  counts: CraftCounts,
  show: CraftVisibility,
  compact = false
): string {
  const parts: string[] = [];
  if (show.diamond) {
    parts.push(
      `${formatStatsNumber(counts.diamond)} ${countUnit(counts.diamond, compact ? 'painting' : 'diamond painting')}`
    );
  }
  if (show.coloring) {
    parts.push(
      `${formatStatsNumber(counts.coloring)} ${countUnit(counts.coloring, compact ? 'page' : 'coloring page')}`
    );
  }
  return parts.join(compact ? ' · ' : ', ');
}

export function completionAxisMax(values: readonly number[]): number {
  return Math.max(2, Math.ceil(Math.max(0, ...values) / 2) * 2);
}

export function monthDateRange(year: number, month: number): { start: string; end: string } {
  const pad = (value: number) => String(value).padStart(2, '0');
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return { start: `${year}-${pad(month)}-01`, end: `${nextYear}-${pad(nextMonth)}-01` };
}

export function formatFinishDuration(startedOn: string | null, completedOn: string): string | null {
  if (!startedOn) return null;
  const days = Math.round((Date.parse(completedOn) - Date.parse(startedOn)) / 86_400_000);
  if (!Number.isFinite(days) || days < 0) return null;
  if (days === 0) return 'Same day';
  return days === 1 ? '1 day' : `${days} days`;
}

export function normalizeTopListGroup(
  items: readonly StatsTopListItem[],
  total: number
): StatsTopListGroup {
  const normalizedTotal = Math.max(0, Number.isFinite(total) ? total : 0);
  const visibleTotal = items.reduce((sum, item) => sum + item.count, 0);

  return {
    total: normalizedTotal,
    items: [...items],
    otherCount: Math.max(0, normalizedTotal - visibleTotal),
  };
}
