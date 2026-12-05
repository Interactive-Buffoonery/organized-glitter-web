import React from 'react';
import { EditableProgressNoteBody } from '@/components/shared/EditableProgressNoteBody';
import { JournalEntryRow } from '@/components/shared/JournalEntryRow';
import type { MarkdownString } from '@/types/markdown';
import type { ProgressNote } from '@/types/project';
import { formatNoteDate } from '@/utils/date/timezoneUtils';

interface ProgressNoteItemProps {
  note: ProgressNote;
  onUpdateNote?: (noteId: string, content: MarkdownString) => Promise<void>;
  onDeleteNote?: (noteId: string) => Promise<void>;
  onDeleteImage?: (noteId: string) => Promise<void>;
  disabled?: boolean;
  journal?: boolean;
}

const ProgressNoteItem = React.memo(
  ({
    note,
    onUpdateNote,
    onDeleteNote,
    onDeleteImage,
    disabled = false,
    journal = false,
  }: ProgressNoteItemProps) => {
    const formattedDate = React.useMemo(
      () => formatNoteDate(note.date, 'MMMM d, yyyy'),
      [note.date]
    );
    const shortDateLabel = React.useMemo(() => formatNoteDate(note.date, 'MMM d'), [note.date]);

    const dateParts = React.useMemo(() => {
      const match = formattedDate.match(/^(\w+)\s+(\d+),\s+(\d+)$/);
      if (!match) return null;
      return { month: match[1], day: match[2], year: match[3] };
    }, [formattedDate]);

    if (journal) {
      return (
        <JournalEntryRow
          dateTime={note.date.slice(0, 10)}
          dateLabel={shortDateLabel || formattedDate}
          dateSublabel={dateParts?.year}
          nodeShape="diamond"
          nodeFilled={Boolean(note.imageUrl)}
        >
          <EditableProgressNoteBody
            note={note}
            formattedDate={formattedDate}
            onUpdateNote={onUpdateNote}
            onDeleteNote={onDeleteNote}
            onDeleteImage={onDeleteImage}
            disabled={disabled}
            instagramStyle={false}
            previewFit="contain"
            contentLayoutClassName="lg:flex lg:items-start lg:gap-4"
            imageContainerClassName="w-full shrink-0 lg:mb-0 lg:w-[min(240px,45%)]"
            textClassName="text-[15px] leading-relaxed"
          />
        </JournalEntryRow>
      );
    }

    return (
      <article className="group/entry py-8 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[88px_minmax(0,1fr)] sm:items-start sm:gap-6 sm:py-10">
        {dateParts ? (
          <>
            <div className="mb-4 flex items-baseline gap-3 sm:hidden">
              <div className="flex items-baseline gap-1.5">
                <span className="font-handwritten text-foreground text-3xl leading-none font-semibold">
                  {dateParts.month} {dateParts.day}
                </span>
                <span className="text-muted-foreground/70 text-xs">{dateParts.year}</span>
              </div>
            </div>
            <div className="hidden pt-1 sm:block">
              <div className="font-handwritten text-foreground/90 text-[40px] leading-none font-bold">
                {dateParts.day}
              </div>
              <div className="text-muted-foreground mt-1.5 text-xs font-semibold tracking-[0.08em] uppercase">
                {dateParts.month}
              </div>
              <div className="text-muted-foreground/60 mt-0.5 text-xs">{dateParts.year}</div>
            </div>
          </>
        ) : null}
        <div className="min-w-0">
          <EditableProgressNoteBody
            note={note}
            formattedDate={formattedDate}
            onUpdateNote={onUpdateNote}
            onDeleteNote={onDeleteNote}
            onDeleteImage={onDeleteImage}
            disabled={disabled}
            instagramStyle={true}
            previewFit="cover"
            textClassName="text-[15px] leading-[1.55] sm:text-base sm:leading-[1.6]"
            actionButtonSize="compact"
          />
        </div>
      </article>
    );
  }
);

export default ProgressNoteItem;
