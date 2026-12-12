import type { RefObject } from 'react';
import {
  COLORING_PAGE_STATUSES,
  getColoringPageStatusPresentation,
} from '@/components/coloring/coloringPagePresentation';
import { StatusPopover } from '@/components/shared/StatusPopover';
import type { ColoringPagesStatusOptions as ColoringPageStatus } from '@/types/pocketbase.types';

const STATUS_OPTIONS = COLORING_PAGE_STATUSES.map(getColoringPageStatusPresentation);

interface ColoringPageStatusSectionProps {
  status: ColoringPageStatus;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  disabled?: boolean;
  saving?: boolean;
  onStatusChange: (status: ColoringPageStatus) => void | Promise<unknown>;
}

export function ColoringPageStatusSection({
  status,
  triggerRef,
  disabled,
  saving,
  onStatusChange,
}: ColoringPageStatusSectionProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="shrink-0 font-semibold">Page status</span>
      <StatusPopover
        align="end"
        label="Page status"
        options={STATUS_OPTIONS}
        current={getColoringPageStatusPresentation(status)}
        triggerRef={triggerRef}
        pending={disabled}
        saving={saving}
        onChange={onStatusChange}
      />
    </div>
  );
}
