import { pb } from '@/lib/pocketbase';

export interface NoteListCursor {
  id: string;
  date: string;
  createdAt: string;
}

export function noteCursorFilter(cursor: NoteListCursor) {
  return pb.filter(
    '(date < {:cursorDate} || (date = {:cursorDate} && created < {:cursorCreated}) || (date = {:cursorDate} && created = {:cursorCreated} && id < {:cursorId}))',
    {
      cursorDate: cursor.date,
      cursorCreated: cursor.createdAt,
      cursorId: cursor.id,
    }
  );
}
