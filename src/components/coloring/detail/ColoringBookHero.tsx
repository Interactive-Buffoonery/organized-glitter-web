import type { RefObject } from 'react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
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
  coverUrl: string;
  updatePending: boolean;
  savingStatus?: boolean;
  onStatusChange: (status: ColoringBookStatus) => void;
}

export const ColoringBookHero = ({
  book,
  triggerRef,
  coverUrl,
  updatePending,
  savingStatus = false,
  onStatusChange,
}: ColoringBookHeroProps) => (
  <div className="flex items-center gap-3">
    {coverUrl && (
      <PrivateFileImage
        src={coverUrl}
        alt={book.title}
        className="border-border/60 h-[68px] w-[52px] shrink-0 rounded-md border object-cover"
      />
    )}
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
      <span className="font-semibold">Book status</span>
      <StatusPopover
        label="Book status"
        align="end"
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
