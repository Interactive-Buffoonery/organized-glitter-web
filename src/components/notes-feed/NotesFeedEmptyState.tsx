import { Link } from 'react-router-dom';
import { textLinkActionClass } from '@/components/ui/variants';

type NotesFeedEmptyStateCraft = 'all' | 'diamond' | 'coloring';

const EMPTY_STATE_COPY: Record<NotesFeedEmptyStateCraft, string> = {
  all: 'Add a progress note to a diamond painting or coloring page and it will show up here.',
  diamond: 'Add a progress note to a diamond painting and it will show up here.',
  coloring: 'Add a progress note to a coloring page and it will show up here.',
};

interface NotesFeedEmptyStateProps {
  craft: NotesFeedEmptyStateCraft;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function NotesFeedEmptyState({
  craft,
  hasActiveFilters,
  onClearFilters,
}: NotesFeedEmptyStateProps) {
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
