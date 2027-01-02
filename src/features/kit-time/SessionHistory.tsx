import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import type { useKitSessions } from '@/hooks/queries/useKitTime';
import type { Session } from '@/services/pocketbase/kitTime.service';
import { formatDateOnlyForDisplay } from '@/utils/date/timezoneUtils';
import { KitButton } from './KitSheet';
import { clockLabel, clockText, elapsed, type Timer } from './timer';
import { durationText, durationWords, sessionDate } from './session';

export function TimerReadout({ timer, full }: { timer?: Timer; full?: boolean }) {
  const zone = useUserTimezone();
  const [now, setNow] = useState(Date.now);
  const running = timer?.pausedAt === null;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running]);
  const current = timer ? Math.max(now, timer.pauses.at(-1)?.[1] ?? timer.start) : now;
  const ms = timer ? elapsed(timer, current) : 0;
  if (!full) return <span>{clockText(ms)}</span>;
  const breaks = timer && running ? Math.floor((current - timer.start - ms) / 60000) : 0;
  return (
    <div className="grid justify-items-center gap-[7px] py-[25px] text-center tabular-nums [@media(max-height:670px)]:py-[18px]">
      <time
        role="timer"
        className="text-[clamp(44px,14vw,56px)] leading-[1.15] font-[570] tracking-[-.045em]"
      >
        {clockText(ms)}
      </time>
      {timer && (
        <div className="text-muted-foreground flex flex-wrap justify-center gap-x-[18px] gap-y-1 text-sm">
          <span>{running ? 'Started ' + clockLabel(timer.start, zone) : 'Paused'}</span>
          {breaks > 0 && <span>{durationWords(breaks)} on break</span>}
        </div>
      )}
    </div>
  );
}

export function SessionHistory({
  sessions,
  edit,
}: {
  sessions: ReturnType<typeof useKitSessions>;
  edit: (entry: Session) => void;
}) {
  const zone = useUserTimezone();
  const [limit, setLimit] = useState(10);
  if (sessions.isPending) return <p role="status">Loading sessions…</p>;
  if (sessions.isError)
    return (
      <div role="alert">
        Couldn’t load sessions.{' '}
        <KitButton variant="link" onClick={() => void sessions.refetch()}>
          Try again
        </KitButton>
      </div>
    );
  const rows = sessions.data;
  if (!rows.length)
    return <p className="text-muted-foreground py-[18px] text-center">No sessions yet.</p>;
  return (
    <div className="divide-border/75 min-w-0 divide-y">
      {rows.slice(0, limit).map(row => (
        <button
          key={row.id}
          type="button"
          className="focus-visible:ring-ring/50 hover:bg-primary/5 flex min-h-11 w-full items-center gap-2.5 py-3 text-left last:pb-[5px] focus-visible:ring-2"
          onClick={() => edit(row)}
        >
          <span className="grid min-w-0 grow gap-[3px] wrap-anywhere">
            <b className="font-semibold">
              {formatDateOnlyForDisplay(sessionDate(row, zone)) || 'No date'}
            </b>
            {row.note && (
              <span className="text-muted-foreground line-clamp-2 text-sm">{row.note}</span>
            )}
          </span>
          <strong className="shrink-0 font-[550] tabular-nums">{durationText(row.minutes)}</strong>
          <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
        </button>
      ))}
      {rows.length > limit && (
        <KitButton variant="link" onClick={() => setLimit(limit + 10)}>
          Earlier sessions
        </KitButton>
      )}
    </div>
  );
}
