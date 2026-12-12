import { useState, type RefObject } from 'react';
import { Check, LoaderCircle, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { StatusLabel, type StatusOption } from './StatusLabel';

export function StatusPopover<T extends string>({
  label,
  options,
  current,
  triggerRef,
  pending = false,
  saving = false,
  align = 'start',
  onChange,
}: {
  label: string;
  options: readonly StatusOption<T>[];
  current: StatusOption<T>;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  pending?: boolean;
  saving?: boolean;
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
          className="border-border bg-card text-foreground hover:bg-muted hover:text-foreground h-auto min-h-11 min-w-0 shrink gap-1.5 rounded-full border px-3 py-2 text-sm leading-tight font-semibold whitespace-normal"
        >
          <StatusLabel {...current} />
          {saving && (
            <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          )}
          <ChevronDown className="text-muted-foreground size-3 shrink-0" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <span role="status" className="sr-only">
        {saving && 'Saving status…'}
      </span>
      <PopoverContent
        align={align}
        aria-label={label}
        collisionPadding={12}
        className="border-border bg-card text-foreground max-h-[var(--radix-popover-content-available-height)] w-64 max-w-[calc(100vw-2rem)] space-y-0.5 overflow-y-auto overscroll-contain rounded-xl p-1.5"
      >
        {options.map(option => (
          <div key={option.value}>
            {option.value === 'archived' && <hr className="border-border my-1" />}
            <Button
              type="button"
              variant="ghost"
              aria-pressed={current.value === option.value}
              className="text-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-muted h-auto min-h-11 w-full justify-start rounded-lg px-3 text-left whitespace-normal"
              onClick={() => {
                setOpen(false);
                if (option.value !== current.value) onChange(option.value);
              }}
              disabled={pending}
            >
              <StatusLabel {...option} />
              {option.value === current.value && (
                <Check aria-hidden="true" className="ml-auto size-4 shrink-0" />
              )}
            </Button>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
