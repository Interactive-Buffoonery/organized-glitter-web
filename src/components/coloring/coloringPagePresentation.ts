import {
  CheckmarkCircle02Icon,
  Clock01Icon,
  DashedLineCircleIcon,
  PaintBoardIcon,
  PauseCircleIcon,
} from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@hugeicons/react';
import type { ColoringPagesStatusOptions } from '@/types/pocketbase.types';
import {
  COLORING_PAGE_STATUS_DOT,
  COLORING_PAGE_STATUS_ICON_TEXT,
  getColoringPageStatusLabel,
} from '@/utils/statusColors';

const COLORING_PAGE_STATUS_ICON: Record<ColoringPagesStatusOptions, IconSvgElement> = {
  not_started: DashedLineCircleIcon,
  palette_chosen: PaintBoardIcon,
  in_progress: Clock01Icon,
  on_hold: PauseCircleIcon,
  completed: CheckmarkCircle02Icon,
};

export const COLORING_PAGE_STATUSES = Object.keys(
  COLORING_PAGE_STATUS_ICON
) as ColoringPagesStatusOptions[];

export function getColoringPageStatusPresentation(status: ColoringPagesStatusOptions) {
  return {
    value: status,
    label: getColoringPageStatusLabel(status),
    icon: COLORING_PAGE_STATUS_ICON[status],
    dotClassName: COLORING_PAGE_STATUS_DOT[status],
    iconClassName: COLORING_PAGE_STATUS_ICON_TEXT[status],
  };
}

export function getColoringPageStatusAriaLabel(status: ColoringPagesStatusOptions): string {
  return `Status: ${getColoringPageStatusLabel(status)}`;
}
