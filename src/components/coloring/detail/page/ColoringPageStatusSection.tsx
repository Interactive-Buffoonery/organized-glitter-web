import type { RefObject } from 'react';
import {
  COLORING_PAGE_STATUSES,
  getColoringPageStatusPresentation,
} from '@/components/coloring/coloringPagePresentation';
import { StatusBar } from '@/components/shared/StatusBar';
import type { ColoringPagesStatusOptions as ColoringPageStatus } from '@/types/pocketbase.types';

const STATUS_OPTIONS = COLORING_PAGE_STATUSES.map(getColoringPageStatusPresentation);

interface ColoringPageStatusSectionProps {
  status: ColoringPageStatus;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  disabled?: boolean;
  onStatusChange: (status: ColoringPageStatus) => void | Promise<unknown>;
}

export function ColoringPageStatusSection({
  status,
  triggerRef,
  disabled,
  onStatusChange,
}: ColoringPageStatusSectionProps) {
  return (
    <StatusBar
      label="Page status"
      options={STATUS_OPTIONS}
      current={getColoringPageStatusPresentation(status)}
      triggerRef={triggerRef}
      disabled={disabled}
      onValueChange={onStatusChange}
    />
  );
}
