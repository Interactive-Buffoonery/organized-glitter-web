import { useRef } from 'react';
import { useSessionWrite } from '@/hooks/mutations/useKitTracking';
import { dismissNotification, notify } from '@/lib/notifications';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import {
  sessionId,
  type ActiveSession,
  type Session,
  type SessionFields,
  type SessionWrite,
} from '@/services/pocketbase/kitTime.service';
import type { Kit } from './KitSheet';
import { restoreKitControl } from './restoreKitControl';
import { durationWords } from './session';
import { pause, resume, startTimer } from './timer';

type Page = 'timer' | 'sessions';
type Editor = { origin: Page; entry?: Session; timed?: boolean };
export type Screen = Page | Editor | null;

export function useSessionActions(
  project: Kit,
  active: ActiveSession | undefined,
  show: (screen: Screen) => void,
  getTrigger: () => HTMLButtonElement | null
) {
  const mutation = useSessionWrite(project);
  const lastUndo = useRef<string>(null);
  const writing = useRef(false);
  const pending = mutation.isPending;

  function write(change: SessionWrite, after: (saved: Session | null) => void) {
    if (writing.current) return;
    writing.current = true;
    if (lastUndo.current) {
      dismissNotification(lastUndo.current);
      lastUndo.current = null;
    }
    const identity = captureSessionIdentity();
    mutation.mutate(
      { write: change, identity },
      {
        onSuccess: saved => {
          if (isCurrentSessionIdentity(identity)) after(saved);
        },
        onSettled: () => {
          writing.current = false;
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
    const paused = active.timer.pausedAt !== null;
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
    const trigger = getTrigger();
    show(null);
    restoreKitControl(trigger);
    // A toast that is already fading out will also remove updates to the same ID.
    const id = 'kit-session-' + sessionId();
    lastUndo.current = id;
    notify({
      id,
      title,
      kind: 'info',
      durationMs: 10_000,
      position: 'bottom-center',
      className: 'kit-session-notification',
      action: {
        label: 'Undo',
        onClick: () => {
          if (lastUndo.current !== id || !isCurrentSessionIdentity(identity)) return;
          lastUndo.current = null;
          // Let the toast finish restoring focus before reopening the dialog.
          trigger?.focus({ preventScroll: true });
          write(undo, () => show(page));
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

  function remove(entry: Session, origin: Page) {
    write({ action: 'delete', entry }, () => show(origin));
  }

  return { pending, start, save, toggle, discard, remove };
}

function restoreFields(entry: Session): SessionFields {
  const { started_at, ended_at, minutes, note, timer } = entry;
  return { started_at, ended_at, minutes, note, timer };
}
