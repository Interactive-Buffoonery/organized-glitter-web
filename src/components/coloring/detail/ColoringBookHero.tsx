import type { RefObject } from 'react';
import { StatusPopover } from '@/components/shared/StatusPopover';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import type { ColoringBooksStatusOptions as ColoringBookStatus } from '@/types/pocketbase.types';
import {
  COLORING_BOOK_STATUS_OPTIONS,
  getColoringBookStatusPresentation,
} from '../coloringBookStatusPresentation';

interface ColoringBookHeroProps {
  book: ColoringBookDTO;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  updatePending: boolean;
  savingStatus?: boolean;
  onStatusChange: (status: ColoringBookStatus) => void;
}

export const ColoringBookHero = ({
  book,
  triggerRef,
  updatePending,
  savingStatus = false,
  onStatusChange,
}: ColoringBookHeroProps) => (
  <div className="flex items-center gap-3">
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
      <span className="font-semibold">Book status</span>
      <StatusPopover
        label="Book status"
        options={COLORING_BOOK_STATUS_OPTIONS}
        current={getColoringBookStatusPresentation(book.status)}
        triggerRef={triggerRef}
        pending={updatePending}
        saving={savingStatus}
        onChange={onStatusChange}
      />
    </div>
  </div>
);
