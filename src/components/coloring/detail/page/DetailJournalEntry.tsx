import React from 'react';
import { EditableProgressNoteBody } from '@/components/shared/EditableProgressNoteBody';
import { JournalEntryRow } from '@/components/shared/JournalEntryRow';
import type { MarkdownString } from '@/types/markdown';
import type { ProgressNote } from '@/types/project';
import { formatNoteDate } from '@/utils/date/timezoneUtils';

interface DetailJournalEntryProps {
  note: ProgressNote;
  onUpdateNote?: (noteId: string, content: MarkdownString) => Promise<void>;
  onDeleteNote?: (noteId: string) => Promise<void>;
  onDeleteImage?: (noteId: string) => Promise<void>;
  disabled?: boolean;
}

const DetailJournalEntry = React.memo(
  ({
    note,
    onUpdateNote,
    onDeleteNote,
    onDeleteImage,
    disabled = false,
  }: DetailJournalEntryProps) => {
    const formattedDate = React.useMemo(
      () => formatNoteDate(note.date, 'MMMM d, yyyy'),
      [note.date]
    );
    const shortDateLabel = React.useMemo(() => formatNoteDate(note.date, 'MMM d'), [note.date]);
    const yearLabel = formattedDate.match(/\d{4}$/)?.[0];

    return (
      <JournalEntryRow
        dateTime={note.date.slice(0, 10)}
        dateLabel={shortDateLabel}
        dateSublabel={yearLabel}
        nodeShape="circle"
        nodeFilled={Boolean(note.imageUrl)}
      >
        <EditableProgressNoteBody
          note={note}
          formattedDate={formattedDate}
          onUpdateNote={onUpdateNote}
          onDeleteNote={onDeleteNote}
          onDeleteImage={onDeleteImage}
          disabled={disabled}
          instagramStyle={true}
          contentLayoutClassName="lg:flex lg:items-start lg:gap-5"
          imageContainerClassName="lg:mb-0 lg:w-60 lg:shrink-0"
          textClassName="text-[15px] leading-[1.55] sm:text-base sm:leading-[1.6]"
        />
      </JournalEntryRow>
    );
  }
);

export default DetailJournalEntry;
