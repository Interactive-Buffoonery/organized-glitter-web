import { Button } from '@/components/ui/button';

export function FinishDatePrompt({
  status,
  completedAt,
  onToday,
  onPickDate,
  disabled,
}: {
  status: string;
  completedAt: string;
  onToday: () => void;
  onPickDate: () => void;
  disabled?: boolean;
}) {
  if (status !== 'completed' || completedAt) return null;
  return (
    <div className="border-border/60 bg-card space-y-2 rounded-xl border p-3">
      <p className="text-sm font-medium">Finish date (optional)</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="touch" disabled={disabled} onClick={onToday}>
          Today
        </Button>
        <Button
          type="button"
          variant="link"
          className="min-h-11 px-1"
          disabled={disabled}
          onClick={onPickDate}
        >
          Choose date
        </Button>
      </div>
    </div>
  );
}
