import { useRef, useState } from 'react';
import { ChevronRight, Pause, Play, Plus, Square, Timer as TimerIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSessionWrite } from '@/hooks/mutations/useKitTracking';
import { useKitSessions, useKitTimers } from '@/hooks/queries/useKitTime';
import { betaFeature } from '@/lib/releaseFeatures';
import { notify } from '@/lib/notifications';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import {
  sessionId,
  type Session,
  type SessionFields,
  type SessionWrite,
} from '@/services/pocketbase/kitTime.service';
import { KitButton, KitHero, KitSheet, type Kit } from './KitSheet';
import { restoreKitControl } from './restoreKitControl';
import { SessionEditor } from './SessionEditor';
import { SessionHistory, TimerReadout } from './SessionHistory';
import { durationWords } from './session';
import { pause, resume, startTimer } from './timer';

type Page = 'timer' | 'sessions';
type Editor = { origin: Page; entry?: Session; timed?: boolean };
type Screen = Page | Editor | null;
type Props = { project: Kit; compact?: boolean; home?: boolean };

export function HomeKitTime({ id, title, imageUrl }: Pick<Kit, 'id' | 'title' | 'imageUrl'>) {
  const { user } = useAuth();
  return (
    user && <KitTime key={user.id + id} home project={{ id, title, imageUrl, userId: user.id }} />
  );
}

export function KitTime(props: Props) {
  return betaFeature('og-kit-time') ? <KitControls {...props} /> : null;
}

function KitControls({ project, compact, home }: Props) {
  const [screen, show] = useState<Screen>(null);
  const timerButton = useRef<HTMLButtonElement>(null);
  const logButton = useRef<HTMLButtonElement>(null);
  const timers = useKitTimers(project.userId);
  const active = timers.data?.find(row => row.project === project.id);
  const timer = active?.timer;
  const paused = timer?.pausedAt != null;
  const sessions = useKitSessions(project.userId, project.id, !!screen);
  const total =
    screen || compact
      ? (sessions.data?.reduce((sum, row) => sum + row.minutes, 0) ?? project.totalMinutes)
      : project.totalMinutes;
  const logged = total === undefined ? '' : durationWords(total) + ' logged';
  const mutation = useSessionWrite(project);
  const pending = mutation.isPending;
  const editor = typeof screen === 'object' ? screen : null;
  const source = editor?.timed ? timers.data : sessions.data;
  const editing = editor?.entry;
  const changed =
    !pending &&
    !!editing &&
    !!source &&
    !source.some(row => row.id === editing.id && row.revision === editing.revision);

  function close() {
    show(null);
    const fromLog = screen === 'sessions' || editor?.origin === 'sessions';
    restoreKitControl((fromLog || compact) && !home ? logButton.current : timerButton.current);
  }

  function write(change: SessionWrite, after: (saved: Session | null) => void) {
    if (pending) return;
    const identity = captureSessionIdentity();
    mutation.mutate(
      { write: change, identity },
      {
        onSuccess: saved => {
          if (isCurrentSessionIdentity(identity)) after(saved);
        },
      }
    );
  }

  function start() {
    const now = Date.now();
    write(
      {
        action: 'create',
        id: sessionId(),
        fields: {
          minutes: 0,
          note: '',
          started_at: new Date(now).toISOString(),
          timer: startTimer(now),
        },
      },
      () => show('timer')
    );
  }

  function toggle(stop: boolean) {
    if (!active) return;
    const next =
      stop || !paused ? pause(active.timer, Date.now()) : resume(active.timer, Date.now());
    const review = (entry: Session | null) => {
      if (stop && entry) show({ origin: 'timer', entry, timed: true });
    };
    if (stop && paused) review(active);
    else write({ action: 'update', entry: active, fields: { timer: next } }, review);
  }

  function undoable(title: string, undo: SessionWrite, page: Page) {
    const identity = captureSessionIdentity();
    const trigger = timerButton.current ?? logButton.current;
    show(null);
    restoreKitControl(trigger, true);
    notify({
      id: 'kit-session-' + project.id,
      title,
      kind: 'info',
      durationMs: 10_000,
      position: 'bottom-center',
      action: {
        label: 'Undo',
        onClick: () => {
          if (isCurrentSessionIdentity(identity)) {
            // Let the toast finish restoring focus before reopening the dialog.
            trigger?.focus({ preventScroll: true });
            mutation.mutate(
              { write: undo, identity },
              {
                onSuccess: () => {
                  if (isCurrentSessionIdentity(identity)) show(page);
                },
              }
            );
          }
        },
      },
    });
  }

  function discard() {
    if (!active) return;
    write({ action: 'delete', entry: active }, () => {
      undoable(
        'Session discarded',
        { action: 'create', id: sessionId(), fields: restoreFields(active) },
        'timer'
      );
    });
  }

  function save({ entry, timed }: Editor, id: string, fields: SessionFields) {
    write(entry ? { action: 'update', entry, fields } : { action: 'create', id, fields }, saved => {
      if (!saved) return;
      undoable(
        durationWords(fields.minutes) + ' saved',
        entry
          ? { action: 'update', entry: saved, fields: restoreFields(entry) }
          : { action: 'delete', entry: saved },
        timed || active ? 'timer' : 'sessions'
      );
    });
  }

  const play = (
    <>
      <Play aria-hidden />
      Start timer
    </>
  );
  const loading = timers.isPending || pending;
  const timeButton = (inSheet = false) =>
    timers.isError && !timers.data ? (
      <KitButton variant="link" onClick={() => void timers.refetch()}>
        Retry timer
      </KitButton>
    ) : (
      <KitButton
        ref={inSheet ? undefined : timerButton}
        variant="link"
        className="text-[15px] tabular-nums max-[365px]:text-sm"
        disabled={loading}
        onClick={() => (timer ? show('timer') : start())}
      >
        {timer ? (
          <>
            {paused && !home ? <Pause aria-hidden /> : <TimerIcon aria-hidden />}
            <TimerReadout timer={timer} />
            {paused && !home && ' paused'}
          </>
        ) : (
          play
        )}
      </KitButton>
    );
  const actions = (inline = false) =>
    timer && (
      <>
        <KitButton
          variant={inline ? 'link' : 'outline'}
          disabled={pending}
          onClick={() => toggle(false)}
          className={inline ? '' : 'min-h-[50px] text-base'}
        >
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          {paused ? 'Resume' : 'Pause'}
        </KitButton>
        <KitButton
          variant={inline ? 'link' : 'default'}
          disabled={pending}
          onClick={() => toggle(true)}
          className={inline ? '' : 'min-h-[50px] text-base'}
        >
          <Square aria-hidden />
          Stop
        </KitButton>
      </>
    );

  const startButton = (
    <KitButton
      disabled={loading || timers.isError}
      className={screen === 'timer' ? 'min-h-[50px] w-full text-base' : ''}
      onClick={start}
    >
      {play}
    </KitButton>
  );
  const history = typeof screen === 'string' && (
    <SessionHistory sessions={sessions} edit={entry => show({ entry, origin: screen })} />
  );

  return (
    <>
      {compact ? (
        <div>
          <div className="text-sm font-medium">Hours</div>
          <div className="flex items-center gap-4">
            <strong className="tabular-nums">{durationWords(total ?? 0)}</strong>
            <KitButton ref={logButton} variant="link" onClick={() => show('sessions')}>
              Sessions <ChevronRight aria-hidden />
            </KitButton>
          </div>
        </div>
      ) : home ? (
        <div className="-mt-[5px] ml-[58px] flex flex-wrap items-center gap-x-[15px] max-[365px]:ml-0 max-[365px]:justify-between">
          {timeButton()}
          {actions(true)}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-[18px] max-[365px]:gap-x-2">
          {timeButton()}
          <KitButton
            ref={logButton}
            variant="link"
            className="text-muted-foreground font-medium max-[365px]:gap-[3px] max-[365px]:text-[13px]"
            onClick={() => show('sessions')}
          >
            {logged}
            <ChevronRight aria-hidden className="size-[15px]" />
          </KitButton>
        </div>
      )}

      {screen === 'timer' && (
        <KitSheet title="Session timer" kit={project} close={close} pending={pending}>
          <KitHero kit={project}>{logged}</KitHero>
          <TimerReadout full timer={timer} />
          {timer ? (
            <>
              <div className="grid grid-cols-2 gap-3">{actions()}</div>
              <KitButton
                variant="link"
                className="text-destructive-text mx-auto mt-1 -mb-2 flex"
                onClick={discard}
                disabled={pending}
              >
                Discard session
              </KitButton>
            </>
          ) : (
            startButton
          )}
          <section className="border-border/75 mt-6 border-t pt-[13px]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold">Sessions</h3>
              <KitButton
                variant="link"
                disabled={pending}
                onClick={() => show({ origin: 'timer' })}
              >
                <Plus aria-hidden />
                Add time
              </KitButton>
            </div>
            {history}
          </section>
        </KitSheet>
      )}
      {screen === 'sessions' && (
        <KitSheet
          title="Sessions"
          kit={project}
          close={close}
          onBack={() => show('timer')}
          pending={pending}
          footer={
            <>
              <KitButton
                variant="outline"
                onClick={() => show({ origin: 'sessions' })}
                disabled={pending}
              >
                <Plus aria-hidden />
                Add time
              </KitButton>
              {!timer && startButton}
            </>
          }
        >
          <div className="grid gap-3.5">
            <KitHero kit={project}>{logged}</KitHero>
            {timer && <div>{timeButton(true)}</div>}
            {history}
          </div>
        </KitSheet>
      )}
      {editor && (
        <SessionEditor
          kit={project}
          entry={editor.entry}
          timed={!!editor.timed}
          changed={changed}
          total={total}
          pending={pending}
          close={close}
          cancel={() => show(editor.origin)}
          save={(id, fields) => save(editor, id, fields)}
          remove={entry => write({ action: 'delete', entry }, () => show(editor.origin))}
        />
      )}
    </>
  );
}

function restoreFields(entry: Session): SessionFields {
  const { started_at, ended_at, minutes, note, timer } = entry;
  return { started_at, ended_at, minutes, note, timer };
}
