import {
  Archive02Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  FavouriteIcon,
  Logout03Icon,
  PackageIcon,
  PauseCircleIcon,
  ShoppingCart01Icon,
  SparklesIcon,
} from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@hugeicons/react';
import type { StatusBarOption } from '@/components/shared/StatusBar';
import type { ProjectStatus } from '@/types/project';
import {
  PROJECT_STATUS_DOT,
  PROJECT_STATUS_ICON_TEXT,
  PROJECT_STATUS_LABEL,
} from '@/utils/statusColors';

const PROJECT_STATUS_ICON: Record<ProjectStatus, IconSvgElement> = {
  wishlist: FavouriteIcon,
  purchased: ShoppingCart01Icon,
  stash: PackageIcon,
  kitted: SparklesIcon,
  progress: Clock01Icon,
  onhold: PauseCircleIcon,
  completed: CheckmarkCircle02Icon,
  archived: Archive02Icon,
  destashed: Logout03Icon,
};

export function getProjectStatusPresentation(
  status: ProjectStatus
): StatusBarOption<ProjectStatus> {
  return {
    value: status,
    label: PROJECT_STATUS_LABEL[status],
    icon: PROJECT_STATUS_ICON[status],
    dotClassName: PROJECT_STATUS_DOT[status],
    iconClassName: PROJECT_STATUS_ICON_TEXT[status],
  };
}

const MORE: ProjectStatus[] = ['archived', 'destashed'];
const ALL = Object.keys(PROJECT_STATUS_ICON) as ProjectStatus[];

export const PROJECT_STATUS_BAR = ALL.filter(s => !MORE.includes(s)).map(
  getProjectStatusPresentation
);
export const PROJECT_STATUS_MORE = MORE.map(getProjectStatusPresentation);
