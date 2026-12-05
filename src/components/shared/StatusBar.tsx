import { useState, type ReactNode, type RefObject } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface StatusBarOption<T extends string> {
  value: T;
  label: string;
  icon: IconSvgElement;
  textClassName: string;
}

interface StatusBarProps<T extends string> {
  label: string;
  options: StatusBarOption<T>[];
  current: StatusBarOption<T>;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  disabled?: boolean;
  trailing?: ReactNode;
  onValueChange: (value: T) => void | Promise<unknown>;
}

export function StatusBar<T extends string>({
  label,
  options,
  current,
  triggerRef,
  disabled = false,
  trailing,
  onValueChange,
}: StatusBarProps<T>) {
  const [preview, setPreview] = useState<StatusBarOption<T> | null>(null);
  const currentInBar = options.some(option => option.value === current.value);
  const previewing = preview && preview.value !== current.value ? preview : null;
  const clearPreview = (option: StatusBarOption<T>) =>
    setPreview(shown => (shown?.value === option.value ? null : shown));

  return (
    <TooltipProvider delayDuration={300}>
      <ToggleGroup
        type="single"
        variant="ghost"
        value={current.value}
        aria-label={label}
        onValueChange={value => {
          if (!value || value === current.value || disabled) return;
          void onValueChange(value as T);
        }}
        className="border-border bg-card/60 w-full gap-0.5 rounded-lg border p-0.5"
      >
        {options.map(option => (
          <Tooltip key={option.value}>
            <TooltipTrigger asChild>
              <ToggleGroupItem
                value={option.value}
                aria-label={option.label}
                aria-disabled={disabled || undefined}
                onClick={event => {
                  if (triggerRef) triggerRef.current = event.currentTarget;
                }}
                onPointerEnter={() => setPreview(option)}
                onPointerLeave={() => clearPreview(option)}
                onFocus={() => setPreview(option)}
                onBlur={() => clearPreview(option)}
                className={cn(
                  'text-muted-foreground h-11 min-w-0 flex-1 rounded-md p-0',
                  'hover:bg-muted/50 hover:text-foreground dark:hover:bg-muted/40',
                  'data-[state=on]:bg-muted data-[state=on]:text-foreground data-[state=on]:hover:bg-muted',
                  disabled && 'cursor-progress'
                )}
              >
                <HugeiconsIcon
                  icon={option.icon}
                  size={20}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className={cn('shrink-0', option.value === current.value && option.textClassName)}
                />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>{option.label}</TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
      <div className="mt-1.5 flex min-h-7 items-center justify-between gap-2 px-1">
        <p
          data-testid="status-bar-caption"
          aria-hidden={currentInBar || undefined}
          className={cn(
            'flex min-w-0 items-center gap-1.5 text-sm font-medium',
            previewing ? 'text-muted-foreground' : 'text-foreground'
          )}
        >
          {previewing ? (
            <span className="truncate">Set to {previewing.label}</span>
          ) : (
            <>
              {!currentInBar && (
                <HugeiconsIcon
                  icon={current.icon}
                  size={16}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className={cn('shrink-0', current.textClassName)}
                />
              )}
              <span className="truncate">{current.label}</span>
            </>
          )}
        </p>
        {trailing}
      </div>
    </TooltipProvider>
  );
}
