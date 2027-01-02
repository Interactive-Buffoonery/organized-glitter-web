import { pb } from '@/lib/pocketbase';
import { expectedRevisionOptions } from '@/services/pocketbase/expectedRevision';
import {
  Collections,
  type ProjectsResponse,
  type TimeEntriesResponse,
} from '@/types/pocketbase.types';
import type { Timer } from '@/features/kit-time/timer';
import type { CanvasGrid } from '@/features/kit-time/sections';

export type Session = TimeEntriesResponse<Timer>;
export type ActiveSession = Session & { timer: Timer };
export type SessionFields = Pick<Session, 'minutes' | 'note'> &
  Partial<Pick<Session, 'started_at' | 'ended_at' | 'timer'>>;
export type SessionWrite =
  | { action: 'create'; id: string; fields: SessionFields }
  | { action: 'update'; entry: Session; fields: Partial<SessionFields> }
  | { action: 'delete'; entry: Session };

export function sessionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 15);
}

export const kitTime = {
  list(user: string, project: string, signal: AbortSignal) {
    return pb.collection(Collections.TimeEntries).getFullList<Session>({
      filter: pb.filter(
        'user = {:user} && project = {:project} && (started_at = "" || ended_at != "")',
        { user, project }
      ),
      sort: '-ended_at,-id',
      signal,
    });
  },
  async timers(user: string, signal: AbortSignal) {
    const entries = await pb.collection(Collections.TimeEntries).getFullList<Session>({
      filter: pb.filter('user = {:user} && started_at != "" && ended_at = ""', { user }),
      signal,
    });
    return entries.filter((entry): entry is ActiveSession => !!entry.timer);
  },
  async write(user: string, project: string, write: SessionWrite) {
    const entries = pb.collection(Collections.TimeEntries);
    if (write.action === 'create') {
      return entries.create<Session>({ id: write.id, user, project, ...write.fields });
    }
    const { entry } = write;
    if (entry.user !== user || entry.project !== project) throw new Error('Session changed');
    const options = expectedRevisionOptions(entry.revision);
    if (write.action === 'update') return entries.update<Session>(entry.id, write.fields, options);
    await entries.delete(entry.id, options);
    return null;
  },
  saveGrid(project: string, revision: number, grid: CanvasGrid | null) {
    return pb
      .collection(Collections.Projects)
      .update<ProjectsResponse<CanvasGrid>>(
        project,
        { canvas_sections: grid },
        expectedRevisionOptions(revision)
      );
  },
};
