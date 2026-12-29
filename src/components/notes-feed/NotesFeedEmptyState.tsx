import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { NoteDayRange } from '@/services/pocketbase/base/noteFeedScope';
import { parseDateOnlyAsLocalDate } from '@/utils/date/timezoneUtils';
import { textLinkActionClass } from '@/components/ui/variants';

type NotesFeedEmptyStateCraft = 'all' | 'diamond' | 'coloring';

const EMPTY_STATE_COPY: Record<NotesFeedEmptyStateCraft, string> = {
  all: 'Add a progress note to a diamond painting or coloring page and it will show up here.',
  diamond: 'Add a progress note to a diamond painting and it will show up here.',
  coloring: 'Add a progress note to a coloring page and it will show up here.',
};

function rangeLabel({ from, to }: NoteDayRange) {
  const start = parseDateOnlyAsLocalDate(from);
  const end = parseDateOnlyAsLocalDate(to);
  if (!start || !end) return `${from}–${to}`;
  const formatter = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: start.getFullYear() === end.getFullYear() ? undefined : 'numeric',
  });
  return formatter.formatRange(start, end).replace(/\s*–\s*/g, '–');
}

interface NotesFeedEmptyStateProps {
  dates: NoteDayRange | null;
  showAllDates: () => void;
  showTextNotes?: () => void;
  craft: NotesFeedEmptyStateCraft;
  collectionOnly: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function NotesFeedEmptyState({
  dates,
  showAllDates,
  showTextNotes,
  craft,
  collectionOnly,
  hasActiveFilters,
  onClearFilters,
}: NotesFeedEmptyStateProps) {
  if (dates) {
    return (
      <div className="space-y-4 py-7 text-center">
        <h2 className="text-foreground text-base font-semibold">
          No {showTextNotes ? 'photos' : 'notes'} for {rangeLabel(dates)}
        </h2>
        <Button type="button" onClick={showTextNotes ?? showAllDates}>
          {showTextNotes ? 'Show all notes' : 'Show all dates'}
        </Button>
      </div>
    );
  }

  if (collectionOnly) {
    return (
      <h2 className="text-foreground py-12 text-center text-base font-semibold">
        No notes in this collection yet
      </h2>
    );
  }

  if (hasActiveFilters) {
    return (
      <div className="py-12 text-center">
        <p className="text-foreground text-base font-semibold">No notes match these filters.</p>
        <p className="text-muted-foreground mt-1.5 text-sm">
          Try a different year, project, or craft.
        </p>
        <div className="mt-4">
          <button type="button" onClick={onClearFilters} className={textLinkActionClass}>
            Clear filters
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="py-12 text-center">
      <h2 className="text-foreground text-base font-semibold">No progress notes yet</h2>
      <p className="text-muted-foreground mx-auto mt-1.5 max-w-md text-sm">
        {EMPTY_STATE_COPY[craft]}
      </p>
      <div className="mt-4">
        <Link to="/dashboard" className={textLinkActionClass}>
          Browse your library
        </Link>
      </div>
    </div>
  );
}
