import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

import {
  getVisibleStatusOptions,
  type StatusOption,
  type StatusFilterProps,
} from './statusOptions';
export type { StatusOption, StatusFilterProps } from './statusOptions';

export function StatusChips<T extends string>({ value, options, onChange }: StatusFilterProps<T>) {
  const selected = Array.isArray(value) ? value : [value];
  const isSelected = (option: StatusOption<T>) => selected.includes(option.value);
  const all = options[0]?.value;
  return (
    <div
      role="group"
      aria-label="Filter by status"
      className="flex min-w-0 gap-2 overflow-x-auto pb-2"
    >
      {getVisibleStatusOptions(options, selected).map(option => (
        <button
          type="button"
          key={option.value}
          aria-pressed={isSelected(option)}
          aria-label={`${option.label}${option.count === undefined ? '' : ` ${option.count}`}`}
          onClick={() => onChange(!Array.isArray(value) && isSelected(option) ? all : option.value)}
          className={cn(
            'border-border text-muted-foreground focus-visible:ring-ring min-h-11 shrink-0 rounded-full border px-3 text-sm whitespace-nowrap focus-visible:ring-2',
            isSelected(option) && 'bg-foreground text-background border-foreground font-semibold'
          )}
        >
          {option.label}
          {option.count !== undefined && (
            <span className="ml-2 tabular-nums opacity-75"> {option.count}</span>
          )}
          {isSelected(option) && option.value !== all && (
            <X aria-hidden className="ml-2 inline size-4" />
          )}
        </button>
      ))}
    </div>
  );
}
