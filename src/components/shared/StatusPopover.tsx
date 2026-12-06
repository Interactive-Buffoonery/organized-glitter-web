import { useState, type RefObject } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { StatusLabel, type StatusOption } from './StatusLabel';

export function StatusPopover<T extends string>({
  label,
  options,
  current,
  triggerRef,
  pending = false,
  align = 'start',
  onChange,
}: {
  label: string;
  options: readonly StatusOption<T>[];
  current: StatusOption<T>;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  pending?: boolean;
  align?: 'start' | 'end';
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={next => setOpen(next && !pending)}>
      <PopoverTrigger ref={triggerRef} asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={`${label}: ${current.label}`}
          aria-disabled={pending}
          onClick={event => {
            if (pending) event.preventDefault();
          }}
          className="border-border bg-card text-foreground hover:bg-muted hover:text-foreground h-auto min-h-11 min-w-0 gap-1.5 rounded-full border px-3 py-2 text-sm leading-tight font-semibold whitespace-normal"
        >
          <StatusLabel {...current} />
          <ChevronDown className="text-muted-foreground size-3 shrink-0" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        aria-label={label}
        className="border-border bg-card text-foreground w-56 max-w-[calc(100vw-2rem)] space-y-0.5 rounded-xl p-1.5"
      >
        {options.map(option => (
          <Button
            key={option.value}
            type="button"
            variant="ghost"
            aria-pressed={current.value === option.value}
            className="text-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-muted min-h-11 w-full justify-start rounded-lg px-3"
            onClick={() => {
              setOpen(false);
              onChange(option.value);
            }}
            disabled={pending}
          >
            <StatusLabel {...option} />
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
