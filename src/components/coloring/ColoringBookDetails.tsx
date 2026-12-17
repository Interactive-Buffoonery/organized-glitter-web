import { Progress } from '@/components/ui/progress';
import { countUnit } from '@/utils/countUnit';
import { getColoringBookStatusLabel, PROJECT_STATUS_TEXT } from '@/utils/statusColors';
import type { ColoringBookCardData } from './coloringBookCardTypes';
import { getColoringCompletedPages } from './coloringBookPresentation';

export function BookStatus({ status }: Pick<ColoringBookCardData, 'status'>) {
  const key = status === 'in_stash' ? 'stash' : status === 'in_progress' ? 'progress' : status;
  return (
    <span className={`font-semibold ${PROJECT_STATUS_TEXT[key]}`}>
      {getColoringBookStatusLabel(status)}
    </span>
  );
}

export function BookPages({
  book,
  compact = false,
  barClassName = 'h-1',
}: {
  book: ColoringBookCardData;
  compact?: boolean;
  barClassName?: string;
}) {
  const completed = getColoringCompletedPages(book);
  const total = compact
    ? String(book.totalPages)
    : `${book.totalPages} ${countUnit(book.totalPages, 'page')}`;
  return (
    <div className="text-muted-foreground space-y-1.5 text-xs tabular-nums">
      <span className="block">
        {completed ? `${completed} of ${total}` : total}
        {compact && <span className="sr-only"> pages</span>}
      </span>
      {completed > 0 && (
        <Progress
          value={(completed / book.totalPages) * 100}
          className={barClassName}
          aria-label={`Completion for ${book.title}`}
        />
      )}
    </div>
  );
}
