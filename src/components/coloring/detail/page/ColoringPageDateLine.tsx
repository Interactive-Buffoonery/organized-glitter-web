import { Button } from '@/components/ui/button';
import { formatDetailDate } from '@/components/shared/detailDates';

export function ColoringPageDateLine({
  showMissingFinish = true,
  startedAt,
  completedAt,
  revealedAt,
  userTimezone,
  onEdit,
}: {
  showMissingFinish?: boolean;
  startedAt: string;
  completedAt: string;
  revealedAt?: string;
  userTimezone: string;
  onEdit: (field: 'startedAt' | 'revealedAt' | 'completedAt') => void;
}) {
  const missing = !startedAt
    ? 'startedAt'
    : showMissingFinish && !completedAt
      ? 'completedAt'
      : null;
  const dates = [
    { field: 'startedAt', label: 'Started', value: startedAt, addLabel: 'add start date' },
    { field: 'revealedAt', label: 'Revealed', value: revealedAt, addLabel: 'Edit reveal date' },
    { field: 'completedAt', label: 'Finished', value: completedAt, addLabel: 'add finish date' },
  ] as const;
  return (
    <dl className="text-sm">
      {dates.map(date => {
        if (!date.value && date.field !== missing) return null;
        const formatted = date.value && formatDetailDate(date.value, userTimezone);
        const display = formatted
          ? [formatted.day, formatted.year].filter(Boolean).join(', ')
          : date.addLabel;
        return (
          <div key={date.field} className="flex min-h-11 items-center justify-between gap-4">
            <dt className="text-muted-foreground">{date.label}</dt>
            <dd>
              <Button
                type="button"
                variant="link"
                aria-label={formatted ? `${date.label} ${display}` : date.addLabel}
                className="text-foreground decoration-primary/60 min-h-11 min-w-11 px-0 font-medium underline"
                onClick={() => onEdit(date.field)}
              >
                <span className="first-letter:uppercase">{display}</span>
              </Button>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
