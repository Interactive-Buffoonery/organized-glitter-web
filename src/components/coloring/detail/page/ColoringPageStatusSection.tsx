import type { RefObject } from 'react';
import {
  CheckmarkCircle02Icon,
  Clock01Icon,
  DashedLineCircleIcon,
  PaintBoardIcon,
  PauseCircleIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { getColoringPageStatusPresentation } from '@/components/coloring/coloringPagePresentation';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import {
  ColoringPagesStatusOptions,
  type ColoringPagesStatusOptions as ColoringPageStatus,
} from '@/types/pocketbase.types';
import { getColoringPageStatusLabel } from '@/utils/statusColors';

const STATUS_ICONS = {
  [ColoringPagesStatusOptions.not_started]: DashedLineCircleIcon,
  [ColoringPagesStatusOptions.palette_chosen]: PaintBoardIcon,
  [ColoringPagesStatusOptions.in_progress]: Clock01Icon,
  [ColoringPagesStatusOptions.on_hold]: PauseCircleIcon,
  [ColoringPagesStatusOptions.completed]: CheckmarkCircle02Icon,
} satisfies Record<ColoringPageStatus, unknown>;

const STATUS_OPTIONS = Object.keys(STATUS_ICONS) as ColoringPageStatus[];

interface ColoringPageStatusSectionProps {
  status: ColoringPageStatus;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  disabled?: boolean;
  onStatusChange: (status: ColoringPageStatus) => void | Promise<unknown>;
}

export function ColoringPageStatusSection({
  status,
  triggerRef,
  disabled = false,
  onStatusChange,
}: ColoringPageStatusSectionProps) {
  return (
    <div className="@container">
      <ToggleGroup
        type="single"
        variant="ghost"
        value={status}
        aria-label="Page status"
        onValueChange={value => {
          if (!value || value === status || disabled) return;
          void onStatusChange(value as ColoringPageStatus);
        }}
        className="border-border bg-card/60 w-full justify-start gap-0.5 rounded-lg border p-0.5"
      >
        {STATUS_OPTIONS.map(option => {
          const label = getColoringPageStatusLabel(option);
          const active = option === status;
          return (
            <ToggleGroupItem
              key={option}
              value={option}
              aria-label={label}
              title={label}
              aria-disabled={disabled || undefined}
              onClick={event => {
                if (triggerRef) triggerRef.current = event.currentTarget;
              }}
              className={cn(
                'data-[state=on]:bg-muted data-[state=on]:text-foreground h-11 rounded-md',
                active
                  ? 'min-w-11 flex-1 justify-center gap-1.5 px-2 @min-[20rem]:justify-start'
                  : 'text-muted-foreground h-11 w-10 shrink-0 p-0',
                disabled && 'cursor-progress'
              )}
            >
              <HugeiconsIcon
                icon={STATUS_ICONS[option]}
                size={20}
                strokeWidth={1.8}
                aria-hidden="true"
                className={cn(
                  'shrink-0',
                  active && getColoringPageStatusPresentation(option).textClassName
                )}
              />
              {active && (
                <span className="hidden truncate text-[13px] font-medium @min-[20rem]:inline">
                  {label}
                </span>
              )}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <p
        className="text-foreground mt-1.5 px-1 text-sm font-medium @min-[20rem]:hidden"
        aria-hidden="true"
      >
        {getColoringPageStatusLabel(status)}
      </p>
    </div>
  );
}
