import { NoteGridPhoto, NotesFeedItem } from './NotesFeedItem';
import { getNotesMonthAnchorId, type NotesFeedMonthGroup } from './groupItemsByMonth';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';

export function NotesTimeline({
  groups,
  grid,
  scoped,
  onHistory,
}: {
  groups: NotesFeedMonthGroup[];
  grid: boolean;
  scoped: boolean;
  onHistory: (item: Note) => void;
}) {
  if (grid) {
    return (
      <div className="mt-3 grid grid-cols-3 gap-0.5">
        {groups.flatMap(({ key, items }) =>
          items.map((item, index) => (
            <div
              key={item.id}
              id={index === 0 ? getNotesMonthAnchorId(key) : undefined}
              className="min-w-0 scroll-mt-[var(--site-header-total-height,76px)]"
            >
              <NoteGridPhoto item={item} />
            </div>
          ))
        )}
      </div>
    );
  }

  return groups.map(({ key, label, items }) => (
    <section
      key={key}
      id={getNotesMonthAnchorId(key)}
      className="scroll-mt-[var(--site-header-total-height,76px)]"
      aria-labelledby={'heading-' + key}
    >
      <h2
        id={'heading-' + key}
        className="palette-sticky-row text-muted-foreground after:bg-border max-lg:bg-background/95 top-[var(--site-header-total-height,76px)] z-10 flex items-center gap-3 pt-4 pb-1 text-sm font-semibold transition-colors duration-200 after:h-px after:flex-1 max-lg:sticky"
      >
        {label}
      </h2>
      <div>
        {items.map((item, index) => (
          <NotesFeedItem
            key={item.id}
            item={item}
            scoped={scoped}
            onHistory={onHistory}
            sameDay={items[index - 1]?.date === item.date}
          />
        ))}
      </div>
    </section>
  ));
}
