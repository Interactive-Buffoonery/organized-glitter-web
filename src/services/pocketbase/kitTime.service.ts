import { pb } from '@/lib/pocketbase';
import { Collections, type TimeEntriesResponse } from '@/types/pocketbase.types';

type EntryFields = Pick<TimeEntriesResponse, 'minutes' | 'note'> &
  Partial<Pick<TimeEntriesResponse, 'started_at' | 'ended_at'>>;

export const kitTime = {
  list(user: string, project: string, signal: AbortSignal) {
    return pb.collection(Collections.TimeEntries).getFullList<TimeEntriesResponse>({
      filter: pb.filter(
        'user = {:user} && project = {:project} && (started_at = "" || ended_at != "")',
        { user, project }
      ),
      sort: '-ended_at,-id',
      signal,
    });
  },
  create(user: string, project: string, fields: EntryFields) {
    return pb.collection(Collections.TimeEntries).create({ user, project, ...fields });
  },
  update(id: string, fields: EntryFields) {
    return pb.collection(Collections.TimeEntries).update(id, fields);
  },
  remove(id: string) {
    return pb.collection(Collections.TimeEntries).delete(id);
  },
};
