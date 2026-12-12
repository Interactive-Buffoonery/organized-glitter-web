import { NotesFeedItem } from './NotesFeedItem';
import { getNotesMonthAnchorId, type NotesFeedMonthGroup } from './groupItemsByMonth';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import { cn } from '@/lib/utils';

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
  return groups.map(({ key, label, items }) => (
    <section
      key={key}
      id={getNotesMonthAnchorId(key)}
      className="scroll-mt-[var(--site-header-total-height,76px)]"
      aria-labelledby={'heading-' + key}
    >
      <h2
        id={'heading-' + key}
        className="text-muted-foreground after:bg-border max-lg:bg-background/95 top-[var(--site-header-total-height,76px)] z-10 flex items-center gap-3 pt-4 pb-1 text-sm font-semibold after:h-px after:flex-1 max-lg:sticky"
      >
        {label}
      </h2>
      <div className={cn(grid && 'mt-3 grid grid-cols-3 gap-1')}>
        {items.map((item, index) => (
          <NotesFeedItem
            key={item.id}
            item={item}
            grid={grid}
            scoped={scoped}
            onHistory={onHistory}
            sameDay={items[index - 1]?.date === item.date}
          />
        ))}
      </div>
    </section>
  ));
}
