import React from 'react';
import { ProgressNote } from '@/types/project';
import { JournalThreadSpine } from '@/components/shared/JournalEntryRow';
import DetailJournalEntry from './DetailJournalEntry';
import type { MarkdownString } from '@/types/markdown';

interface DetailJournalThreadProps {
  progressNotes: ProgressNote[];
  onUpdateProgressNote?: (noteId: string, content: MarkdownString) => Promise<void>;
  onDeleteProgressNote?: (noteId: string) => Promise<void>;
  onDeleteProgressNoteImage?: (noteId: string) => Promise<void>;
  disabled?: boolean;
}

const DetailJournalThread = React.memo(
  ({
    progressNotes,
    onUpdateProgressNote,
    onDeleteProgressNote,
    onDeleteProgressNoteImage,
    disabled = false,
  }: DetailJournalThreadProps) => {
    if (!progressNotes || progressNotes.length === 0) {
      return null;
    }

    return (
      <JournalThreadSpine className="mt-8">
        {progressNotes.map(note => (
          <DetailJournalEntry
            key={note.id}
            note={note}
            onUpdateNote={onUpdateProgressNote}
            onDeleteNote={onDeleteProgressNote}
            onDeleteImage={onDeleteProgressNoteImage}
            disabled={disabled}
          />
        ))}
      </JournalThreadSpine>
    );
  }
);

export default DetailJournalThread;
