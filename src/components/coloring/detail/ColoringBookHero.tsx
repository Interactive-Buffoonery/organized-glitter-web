import type { RefObject } from 'react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { StatusPopover } from '@/components/shared/StatusPopover';
import { Progress } from '@/components/ui/progress';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import {
  ColoringBooksStatusOptions,
  type ColoringBooksStatusOptions as ColoringBookStatus,
} from '@/types/pocketbase.types';
import { COLORING_BOOK_STATUS_DOT, getColoringBookStatusLabel } from '@/utils/statusColors';

const STATUS_OPTIONS = Object.values(ColoringBooksStatusOptions).map(value => ({
  value,
  label: getColoringBookStatusLabel(value),
  dotClassName: COLORING_BOOK_STATUS_DOT[value],
}));

interface ColoringBookHeroProps {
  book: ColoringBookDTO;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  coverUrl: string;
  inProgressPages: number | undefined;
  safeCompletedPages: number;
  safeCompletionPct: number;
  updatePending: boolean;
  onStatusChange: (status: ColoringBookStatus) => void;
}

export const ColoringBookHero = ({
  book,
  triggerRef,
  coverUrl,
  inProgressPages,
  safeCompletedPages,
  safeCompletionPct,
  updatePending,
  onStatusChange,
}: ColoringBookHeroProps) => (
  <div className="space-y-4">
    <div className="flex items-center gap-3.5">
      {coverUrl && (
        <PrivateFileImage
          src={coverUrl}
          alt={book.title}
          className="border-border/60 h-[100px] w-[76px] shrink-0 rounded-lg border object-cover"
        />
      )}
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusPopover
            label="Change book status"
            options={STATUS_OPTIONS}
            current={{
              value: book.status,
              label: getColoringBookStatusLabel(book.status),
              dotClassName: COLORING_BOOK_STATUS_DOT[book.status],
            }}
            triggerRef={triggerRef}
            pending={updatePending}
            onChange={onStatusChange}
          />
        </div>
        <Progress
          value={safeCompletionPct}
          className="h-0.5 max-w-xl"
          aria-label="Book completion"
        />
      </div>
    </div>
    <dl className="border-border bg-card/60 grid grid-cols-3 overflow-hidden rounded-lg border">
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
);
