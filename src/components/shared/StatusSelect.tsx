import type { ComponentProps } from 'react';
import { SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { StatusLabel, type StatusOption } from './StatusLabel';

export function StatusSelect<T extends string>({
  options,
  current,
  compact,
  className,
  ...triggerProps
}: ComponentProps<typeof SelectTrigger> & {
  options: readonly StatusOption<T>[];
  current: StatusOption<T>;
  compact?: boolean;
}) {
  return (
    <>
      <SelectTrigger
        {...triggerProps}
        className={cn(
          'border-border bg-card text-foreground min-h-11 gap-2 font-semibold [&>svg]:size-3 [&>svg]:shrink-0',
          compact && 'w-auto max-w-full rounded-full',
          className
        )}
      >
        <SelectValue>
          <StatusLabel {...current} />
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map(option => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="focus:bg-muted focus:text-foreground dark:focus:bg-muted dark:focus:text-foreground min-h-11"
          >
            <StatusLabel {...option} />
          </SelectItem>
        ))}
      </SelectContent>
    </>
  );
}
