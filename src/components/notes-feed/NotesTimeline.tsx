import { NotesFeedItem } from '@/components/notes-feed/NotesFeedItem';
import type { NotesFeedTab } from '@/components/notes-feed/NotesFeedFilters';
import {
  getNotesMonthAnchorId,
  type NotesFeedMonthGroup,
} from '@/components/notes-feed/groupItemsByMonth';
import { JournalThreadSpine } from '@/components/shared/JournalEntryRow';
import { formatNoteDate } from '@/utils/date/timezoneUtils';

interface NotesTimelineProps {
  groups: NotesFeedMonthGroup[];
  activeCraft: NotesFeedTab;
}

function dayKey(date: string): string {
  return formatNoteDate(date, 'yyyy-MM-dd') || date.slice(0, 10);
}

export function NotesTimeline({ groups, activeCraft }: NotesTimelineProps) {
  const showCraftLabel = activeCraft === 'all';

  return (
    <div className="space-y-10">
      {groups.map(group => (
        <section
          key={group.key}
          id={getNotesMonthAnchorId(group.key)}
          className="scroll-mt-24"
          aria-labelledby={`${getNotesMonthAnchorId(group.key)}-heading`}
        >
          <h2
            id={`${getNotesMonthAnchorId(group.key)}-heading`}
            className="text-muted-foreground mb-5 text-sm font-semibold tracking-tight"
          >
            {group.label}
          </h2>

          <JournalThreadSpine>
            {group.items.map((item, index) => {
              const currentDay = dayKey(item.date);
              const previousItem = group.items[index - 1];
              const nextItem = group.items[index + 1];
              const hideDate = Boolean(previousItem && dayKey(previousItem.date) === currentDay);
              const nextIsSameDay = Boolean(nextItem && dayKey(nextItem.date) === currentDay);

              return (
                <NotesFeedItem
                  key={item.id}
                  item={item}
                  hideDate={hideDate}
                  nextIsSameDay={nextIsSameDay}
                  showCraftLabel={showCraftLabel}
                />
              );
            })}
          </JournalThreadSpine>
        </section>
      ))}
    </div>
  );
}
