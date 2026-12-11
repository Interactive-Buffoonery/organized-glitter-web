import type { RefObject } from 'react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { StatusBar } from '@/components/shared/StatusBar';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import type { ColoringBooksStatusOptions as ColoringBookStatus } from '@/types/pocketbase.types';
import {
  COLORING_BOOK_STATUS_BAR,
  COLORING_BOOK_STATUS_MORE,
  getColoringBookStatusPresentation,
} from '../coloringBookStatusPresentation';

interface ColoringBookHeroProps {
  book: ColoringBookDTO;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  coverUrl: string;
  inProgressPages: number | undefined;
  safeCompletedPages: number;
  updatePending: boolean;
  savingStatus?: boolean;
  onStatusChange: (status: ColoringBookStatus) => void;
}

export const ColoringBookHero = ({
  book,
  triggerRef,
  coverUrl,
  inProgressPages,
  safeCompletedPages,
  updatePending,
  savingStatus = false,
  onStatusChange,
}: ColoringBookHeroProps) => (
  <div className="space-y-3">
    <StatusBar
      label="Book status"
      options={COLORING_BOOK_STATUS_BAR}
      more={COLORING_BOOK_STATUS_MORE}
      current={getColoringBookStatusPresentation(book.status)}
      triggerRef={triggerRef}
      disabled={updatePending}
      saving={savingStatus}
      onValueChange={onStatusChange}
    />
    <div className="flex items-center gap-3">
      {coverUrl && (
        <PrivateFileImage
          src={coverUrl}
          alt={book.title}
          className="border-border/60 h-[68px] w-[52px] shrink-0 rounded-md border object-cover"
        />
      )}
      <dl className="border-border bg-card/60 grid min-w-0 flex-1 grid-cols-3 overflow-hidden rounded-lg border">
        {[
          ['pages', book.totalPages],
          ['done', safeCompletedPages],
          ['in progress', inProgressPages ?? '…'],
        ].map(([label, value]) => (
          <div key={label} className="border-border/60 border-l py-2 text-center first:border-l-0">
            <dd className="font-mono text-sm">{value}</dd>
            <dt className="text-muted-foreground text-xs">{label}</dt>
          </div>
        ))}
      </dl>
    </div>
  </div>
);
