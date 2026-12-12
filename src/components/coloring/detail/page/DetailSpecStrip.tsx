import { Button } from '@/components/ui/button';

export function DetailSpecStrip({
  items,
}: {
  items: {
    id: string;
    label: string;
    value?: string;
    onClick: () => void;
    disabled?: boolean;
    expanded?: boolean;
    controls?: string;
  }[];
}) {
  return (
    <dl className="text-sm">
      {items.map(item => (
        <div
          key={item.id}
          className="border-border/40 flex min-h-11 items-center justify-between gap-4 border-b"
        >
          <dt className="text-muted-foreground shrink-0 first-letter:uppercase">{item.label}</dt>
          <dd className="min-w-0 text-right">
            <Button
              type="button"
              variant="ghost"
              disabled={item.disabled}
              onClick={item.onClick}
              aria-label={`${item.value || 'Add'} ${item.label}`}
              aria-expanded={item.expanded}
              aria-controls={item.expanded ? item.controls : undefined}
              className="h-auto min-h-11 max-w-full min-w-11 justify-end px-0 text-right whitespace-normal"
            >
              {item.value ? (
                <span className="min-w-0 [overflow-wrap:anywhere]">{item.value}</span>
              ) : (
                <span className="text-primary">Add</span>
              )}
            </Button>
          </dd>
        </div>
      ))}
    </dl>
  );
}
