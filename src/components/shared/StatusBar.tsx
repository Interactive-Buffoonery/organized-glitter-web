import { useState, type ReactNode, type RefObject } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { Check, ChevronDown, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { StatusLabel } from './StatusLabel';

export interface StatusBarOption<T extends string> {
  value: T;
  label: string;
  icon: IconSvgElement;
  dotClassName: string;
  iconClassName?: string;
}

interface StatusBarProps<T extends string> {
  label: string;
  options: StatusBarOption<T>[];
  more?: StatusBarOption<T>[];
  current: StatusBarOption<T>;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  disabled?: boolean;
  trailing?: ReactNode;
  onValueChange: (value: T) => void | Promise<unknown>;
}

export function StatusBar<T extends string>({
  label,
  options,
  more,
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
                  'text-muted-foreground relative h-11 min-w-0 flex-1 rounded-md p-0',
                  'hover:bg-muted/50 hover:text-foreground dark:hover:bg-muted/40',
                  'aria-checked:bg-muted aria-checked:text-foreground aria-checked:inset-ring-foreground/65 aria-checked:hover:bg-muted dark:aria-checked:hover:bg-muted aria-checked:inset-ring-2',
                  disabled && 'cursor-progress'
                )}
              >
                <HugeiconsIcon
                  icon={option.icon}
                  size={20}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className={cn('shrink-0', option.value === current.value && option.iconClassName)}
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
          <StatusLabel
            label={previewing ? `Set to ${previewing.label}` : current.label}
            dotClassName={(previewing ?? current).dotClassName}
          />
        </p>
        <div className="flex items-center gap-2">
          <span role="status" className="text-muted-foreground flex items-center gap-1.5 text-xs">
            {disabled && (
              <>
                <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
                Saving status…
              </>
            )}
          </span>
          {more?.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="More statuses"
                  aria-disabled={disabled || undefined}
                  onClick={event => {
                    if (triggerRef) triggerRef.current = event.currentTarget;
                  }}
                  className="text-muted-foreground min-h-11 gap-1 px-2"
                >
                  More
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {more.map(option => (
                  <DropdownMenuItem
                    key={option.value}
                    disabled={disabled}
                    onSelect={() => {
                      if (option.value !== current.value) void onValueChange(option.value);
                    }}
                    className="min-h-11 gap-2"
                  >
                    <HugeiconsIcon
                      icon={option.icon}
                      size={18}
                      strokeWidth={1.8}
                      aria-hidden="true"
                      className={option.iconClassName}
                    />
                    <span className="flex-1">{option.label}</span>
                    {option.value === current.value && (
                      <Check className="size-4" aria-label="Current status" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {trailing}
        </div>
      </div>
    </TooltipProvider>
  );
}
