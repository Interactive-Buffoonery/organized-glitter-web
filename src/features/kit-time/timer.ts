import { fromAbsolute, parseDateTime, toCalendarDateTime, toZoned } from '@internationalized/date';

export type Span = [number, number];
export type Timer = {
  start: number;
  pausedAt: number | null;
  pauses: Span[];
  breaks: Span[];
};

export function startTimer(start: number): Timer {
  return { start, pausedAt: null, pauses: [], breaks: [] };
}

export function pause(timer: Timer, now: number): Timer {
  const last = timer.pauses.at(-1)?.[1] ?? timer.start;
  return { ...timer, pausedAt: timer.pausedAt ?? Math.max(last, now) };
}

export function resume(timer: Timer, now: number): Timer {
  if (timer.pausedAt === null) return timer;
  return {
    ...timer,
    pausedAt: null,
    pauses: [...timer.pauses, [timer.pausedAt, Math.max(now, timer.pausedAt)]],
  };
}

function covered(spans: Span[]) {
  let end = 0;
  let total = 0;
  for (const [from, to] of [...spans].sort(([a], [b]) => a - b)) {
    total += Math.max(0, to - Math.max(from, end));
    end = Math.max(to, end);
  }
  return total;
}

export function elapsed(timer: Timer, now: number) {
  return Math.max(0, (timer.pausedAt ?? now) - timer.start - covered(timer.pauses));
}

export function breakMinutes(timer: Timer) {
  return Math.round(covered([...timer.pauses, ...timer.breaks]) / 60_000);
}

export function adjustBreaks(timer: Timer, breaks: Span[], minutes: number) {
  if (
    breaks.some(
      ([from, to]) =>
        !(from >= timer.start && from < to && timer.pausedAt != null && to <= timer.pausedAt)
    )
  )
    return 'The break must start and end during this session.';
  const change = breakMinutes({ ...timer, breaks }) - breakMinutes(timer);
  if (breaks.length > timer.breaks.length && change === 0) return 'That time is already on break.';
  if (minutes - change < 1) return 'Leave at least a minute of painting time.';
  return minutes - change;
}

export function clockText(ms: number) {
  return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
    .map(n => String(n).padStart(2, '0'))
    .join(':');
}

export function clockLabel(ms: number, zone: string, withDate = false) {
  return new Date(ms).toLocaleString('en-US', {
    timeZone: zone,
    hour: 'numeric',
    minute: '2-digit',
    ...(withDate && { month: 'short', day: 'numeric' }),
  });
}

export function wallTime(ms: number, zone: string) {
  return toCalendarDateTime(fromAbsolute(ms, zone)).toString().slice(0, 16);
}

export function breakTime(value: string, zone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return NaN;
  try {
    return toZoned(parseDateTime(value), zone, 'reject').toDate().getTime();
  } catch {
    return NaN;
  }
}
