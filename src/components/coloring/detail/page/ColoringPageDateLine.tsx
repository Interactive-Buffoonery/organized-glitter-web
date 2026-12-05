import { Button } from '@/components/ui/button';
import { formatDateInUserTimezone } from '@/utils/date/timezoneUtils';

export function ColoringPageDateLine({
  startedAt,
  completedAt,
  revealedAt,
  userTimezone,
  onEdit,
}: {
  startedAt: string;
  completedAt: string;
  revealedAt?: string;
  userTimezone: string;
  onEdit: (field: 'startedAt' | 'revealedAt' | 'completedAt') => void;
}) {
  const dates = [
    { field: 'startedAt' as const, label: 'Started', value: startedAt },
    { field: 'revealedAt' as const, label: 'Revealed', value: revealedAt },
    { field: 'completedAt' as const, label: 'Finished', value: completedAt },
  ].filter(date => date.value);
  const missing = !startedAt ? 'startedAt' : !completedAt ? 'completedAt' : null;
  return (
    // ponytail: each item carries a leading dot in a clipped gutter, so a wrapped line never starts with one
    <div className="overflow-x-clip">
      <div className="text-muted-foreground -ml-3 flex flex-wrap items-center text-sm">
        {dates.map(date => (
          <span key={date.label} className="relative inline-flex items-center pl-3">
            <span aria-hidden="true" className="absolute left-0 w-3 text-center">
              ·
            </span>
            <Button
              type="button"
              variant="link"
              className="min-h-11 px-1 text-sm text-current"
              onClick={() => onEdit(date.field)}
            >
              {date.label}{' '}
              {formatDateInUserTimezone(date.value!, userTimezone, 'EEE, MMM d').replace(
                /^[^,]+, /,
                ''
              )}
            </Button>
          </span>
        ))}
        {missing && (
          <span className="relative inline-flex items-center pl-3">
            <span aria-hidden="true" className="absolute left-0 w-3 text-center">
              ·
            </span>
            <Button
              type="button"
              variant="link"
              className="min-h-11 px-1 text-sm"
              onClick={() => onEdit(missing)}
            >
              add {missing === 'startedAt' ? 'start' : 'finish'} date
            </Button>
          </span>
        )}
      </div>
    </div>
  );
}
