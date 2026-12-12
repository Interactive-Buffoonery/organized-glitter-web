import type { StatusOption } from '@/components/shared/StatusLabel';
import type { ColoringBooksStatusOptions as ColoringBookStatus } from '@/types/pocketbase.types';
import { COLORING_BOOK_STATUS_DOT, getColoringBookStatusLabel } from '@/utils/statusColors';

export function getColoringBookStatusPresentation(
  status: ColoringBookStatus
): StatusOption<ColoringBookStatus> {
  return {
    value: status,
    label: getColoringBookStatusLabel(status),
    dotClassName: COLORING_BOOK_STATUS_DOT[status],
  };
}

export const COLORING_BOOK_STATUS_OPTIONS = (
  Object.keys(COLORING_BOOK_STATUS_DOT) as ColoringBookStatus[]
).map(getColoringBookStatusPresentation);
