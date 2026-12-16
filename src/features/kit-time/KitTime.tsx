import { betaFeature } from '@/lib/releaseFeatures';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { kitTime } from '@/services/pocketbase/kitTime.service';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { formatDetailDateText } from '@/components/shared/detailDates';
import { getCurrentDateInUserTimezone } from '@/utils/date/timezoneUtils';
import type { Project } from '@/types/project';
import type { TimeEntriesResponse } from '@/types/pocketbase.types';
import { durationText, sessionDate, sessionFields } from './session';

type Kit = Pick<Project, 'id' | 'userId' | 'title' | 'totalMinutes'>;
type SessionWrite =
  | { action: 'add'; fields: Parameters<typeof kitTime.create>[2] }
  | { action: 'edit'; id: string; fields: Parameters<typeof kitTime.update>[1] }
  | { action: 'delete'; id: string };
type Screen = 'list' | 'new' | TimeEntriesResponse;
const timeKey = (kit: Kit) => queryKeys.projects.sessions(kit.userId, kit.id);

export function KitTime({ project, compact = false }: { project: Kit; compact?: boolean }) {
  const [screen, setScreen] = useState<Screen | null>(null);
  if (!betaFeature('og-kit-time')) return null;
  const total = durationText(project.totalMinutes ?? 0);
  const sessions = (
    <Button
      type="button"
      variant="link"
      className="min-h-11 px-0"
      onClick={() => setScreen('list')}
    >
      Sessions <ChevronRight aria-hidden />
    </Button>
  );
  const add = (
    <Button type="button" variant="outline" className="min-h-11" onClick={() => setScreen('new')}>
      <Plus aria-hidden />
      Add time
    </Button>
  );
  return (
    <section>
      {compact ? (
        <>
          <div className="text-sm font-medium">Hours</div>
          <div className="flex items-center gap-4">
            <strong className="tabular-nums">{total}</strong>
            {sessions}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Time</h3>
            {sessions}
          </div>
          <p className="mb-3 font-semibold tabular-nums">{total}</p>
          {add}
        </>
      )}
      {screen && <SessionDialog project={project} screen={screen} onChange={setScreen} />}
    </section>
  );
}

function SessionDialog({
  project,
  screen,
  onChange,
}: {
  project: Kit;
  screen: Screen;
  onChange: (screen: Screen | null) => void;
}) {
  const zone = useUserTimezone();
  const client = useQueryClient();
  const [limit, setLimit] = useState(10);
  const list = useQuery({
    queryKey: timeKey(project),
    queryFn: ({ signal }) => kitTime.list(project.userId, project.id, signal),
    enabled: screen === 'list',
  });
  const action = useMutation({
    meta: { label: 'kit_time' },
    mutationFn: async (write: SessionWrite) => {
      const identity = captureSessionIdentity();
      if (identity.accountId !== project.userId) throw new Error('Session changed');
      if (write.action === 'delete') await kitTime.remove(write.id);
      else if (write.action === 'edit') await kitTime.update(write.id, write.fields);
      else await kitTime.create(project.userId, project.id, write.fields);
      return identity;
    },
    onSuccess: async identity => {
      if (!isCurrentSessionIdentity(identity)) return;
      await Promise.all(
        [
          timeKey(project),
          queryKeys.projects.detail(project.id),
          queryKeys.projects.lists(),
          queryKeys.stats.kitReport(project.userId, 'Time logged', zone),
        ].map(queryKey => client.invalidateQueries({ queryKey }))
      );
      if (isCurrentSessionIdentity(identity)) onChange('list');
    },
    retry: false,
  });
  const change = (next: Screen | null) => {
    if (action.isPending) return;
    action.reset();
    onChange(next);
  };
  const rows = list.data ?? [];
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) change(null);
      }}
    >
      <DialogContent
        layout="keyboard-safe-sheet"
        className="max-h-[100dvh] content-start overflow-y-auto p-4 sm:max-h-[85dvh] sm:p-6"
        showCloseButton={screen === 'list'}
      >
        <DialogTitle>
          {screen === 'list' ? 'Sessions' : screen === 'new' ? 'Add time' : 'Edit session'}
        </DialogTitle>
        <DialogDescription>{project.title}</DialogDescription>
        {screen === 'list' ? (
          <>
            {list.isPending ? (
              <p role="status">Loading sessions…</p>
            ) : list.isError ? (
              <div role="alert">
                Couldn’t load sessions.{' '}
                <Button type="button" variant="link" onClick={() => void list.refetch()}>
                  Try again
                </Button>
              </div>
            ) : (
              <>
                <strong className="tabular-nums">
                  {durationText(rows.reduce((sum, row) => sum + row.minutes, 0))}
                </strong>
                {!rows.length && <p>No sessions yet.</p>}
                <div className="divide-border/60 divide-y">
                  {rows.slice(0, limit).map(row => (
                    <button
                      key={row.id}
                      type="button"
                      className="flex min-h-12 w-full items-center gap-2 py-2 text-left"
                      onClick={() => change(row)}
                    >
                      <span className="min-w-0 grow">
                        {formatDetailDateText(sessionDate(row, zone), zone) || 'No date'}
                        {row.note && (
                          <span className="text-muted-foreground block truncate text-sm">
                            {row.note}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums">{durationText(row.minutes)}</span>
                      <ChevronRight className="size-4 shrink-0" aria-hidden />
                    </button>
                  ))}
                </div>
                {rows.length > limit && (
                  <Button type="button" variant="link" onClick={() => setLimit(limit + 10)}>
                    Earlier sessions
                  </Button>
                )}
              </>
            )}
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => change('new')}
            >
              <Plus aria-hidden />
              Add time
            </Button>
          </>
        ) : (
          <SessionEditor
            entry={screen === 'new' ? undefined : screen}
            zone={zone}
            pending={action.isPending}
            cancel={() => change(screen === 'new' ? null : 'list')}
            save={action.mutate}
          />
        )}
        {action.isError && (
          <p role="alert">Couldn’t confirm the change. Check Sessions before trying again.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SessionEditor({
  entry,
  zone,
  pending,
  cancel,
  save,
}: {
  entry?: TimeEntriesResponse;
  zone: string;
  pending: boolean;
  cancel: () => void;
  save: (write: SessionWrite) => void;
}) {
  const [date, setDate] = useState(() =>
    entry ? sessionDate(entry, zone) : getCurrentDateInUserTimezone(zone)
  );
  const [hours, setHours] = useState(entry ? String(Math.floor(entry.minutes / 60)) : '');
  const [minutes, setMinutes] = useState(entry ? String(entry.minutes % 60) : '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [invalid, setInvalid] = useState(false);
  const [confirm, setConfirm] = useState(false);
  if (confirm && entry)
    return (
      <>
        <p>
          Delete this session? The total time recorded for the kit drops by{' '}
          {durationText(entry.minutes)}.
        </p>
        <Button
          type="button"
          disabled={pending}
          variant="destructive"
          onClick={() => save({ action: 'delete', id: entry.id })}
        >
          Delete session
        </Button>
        <Button type="button" disabled={pending} variant="ghost" onClick={() => setConfirm(false)}>
          Cancel
        </Button>
      </>
    );
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        const fields = sessionFields(date, hours, minutes, zone, entry);
        if (!fields) {
          setInvalid(true);
          return;
        }
        save(
          entry
            ? { action: 'edit', id: entry.id, fields: { ...fields, note } }
            : { action: 'add', fields: { ...fields, note } }
        );
      }}
    >
      <fieldset disabled={pending} className="min-w-0 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="session-date">Date</Label>
          <DateField
            id="session-date"
            inputClassName="min-h-11"
            value={date}
            clearable
            onChange={setDate}
          />
        </div>
        <fieldset className="min-w-0 space-y-2">
          <legend className="text-sm font-medium">How long</legend>
          <div className="flex items-center gap-2">
            <Input
              className="min-h-11"
              inputMode="numeric"
              placeholder="0"
              aria-label="Hours"
              value={hours}
              onChange={e => setHours(e.target.value)}
            />
            h
            <Input
              className="min-h-11"
              inputMode="numeric"
              placeholder="0"
              aria-label="Minutes"
              value={minutes}
              onChange={e => setMinutes(e.target.value)}
            />
            m
          </div>
        </fieldset>
        {invalid && (
          <p role="alert">
            Check the date and enter at least one minute. Use whole hours and 0 to 59 minutes.
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="session-note">Note (optional)</Label>
          <Textarea
            id="session-note"
            maxLength={5000}
            value={note}
            onChange={e => setNote(e.target.value)}
          />
        </div>
        <div className="flex justify-between gap-2">
          <Button type="button" variant="ghost" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            Save
          </Button>
        </div>
        {entry && (
          <Button
            type="button"
            variant="outline"
            className="text-destructive-text w-full"
            onClick={() => setConfirm(true)}
          >
            Delete session
          </Button>
        )}
      </fieldset>
    </form>
  );
}
