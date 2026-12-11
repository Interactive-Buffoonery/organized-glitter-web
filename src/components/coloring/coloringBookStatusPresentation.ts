import {
  Archive02Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  FavouriteIcon,
  LibraryIcon,
  Logout03Icon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@hugeicons/react';
import type { StatusBarOption } from '@/components/shared/StatusBar';
import type { ColoringBooksStatusOptions as ColoringBookStatus } from '@/types/pocketbase.types';
import {
  COLORING_BOOK_STATUS_DOT,
  COLORING_BOOK_STATUS_ICON_TEXT,
  getColoringBookStatusLabel,
} from '@/utils/statusColors';

const COLORING_BOOK_STATUS_ICON: Record<ColoringBookStatus, IconSvgElement> = {
  wishlist: FavouriteIcon,
  purchased: ShoppingCart01Icon,
  in_stash: LibraryIcon,
  in_progress: Clock01Icon,
  completed: CheckmarkCircle02Icon,
  archived: Archive02Icon,
  destashed: Logout03Icon,
};

export function getColoringBookStatusPresentation(
  status: ColoringBookStatus
): StatusBarOption<ColoringBookStatus> {
  return {
    value: status,
    label: getColoringBookStatusLabel(status),
    icon: COLORING_BOOK_STATUS_ICON[status],
    dotClassName: COLORING_BOOK_STATUS_DOT[status],
    iconClassName: COLORING_BOOK_STATUS_ICON_TEXT[status],
  };
}

const MORE: ColoringBookStatus[] = ['archived', 'destashed'];
const ALL = Object.keys(COLORING_BOOK_STATUS_ICON) as ColoringBookStatus[];

export const COLORING_BOOK_STATUS_BAR = ALL.filter(s => !MORE.includes(s)).map(
  getColoringBookStatusPresentation
);
export const COLORING_BOOK_STATUS_MORE = MORE.map(getColoringBookStatusPresentation);
