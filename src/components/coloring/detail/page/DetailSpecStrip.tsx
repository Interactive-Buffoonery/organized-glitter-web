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
    <div className="border-border bg-card/60 grid auto-cols-fr grid-flow-col overflow-hidden rounded-lg border">
      {items.map(item => (
        <Button
          key={item.id}
          type="button"
          variant="ghost"
          disabled={item.disabled}
          onClick={item.onClick}
          aria-label={`${item.value || 'Add'} ${item.label}`}
          aria-expanded={item.expanded}
          aria-controls={item.expanded ? item.controls : undefined}
          className="border-border/60 h-auto min-h-16 min-w-0 flex-col gap-0 rounded-none border-l px-2 py-2 first:border-l-0"
        >
          <span
            className={
              item.value
                ? 'max-w-full truncate text-sm font-medium'
                : 'text-primary text-sm font-semibold'
            }
          >
            {item.value || 'Add'}
          </span>
          <span className="text-muted-foreground text-xs font-normal">{item.label}</span>
        </Button>
      ))}
    </div>
  );
}
