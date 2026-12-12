import type { StatusOption } from '@/components/shared/StatusLabel';
import type { ProjectStatus } from '@/types/project';
import { PROJECT_STATUS_DOT, PROJECT_STATUS_LABEL } from '@/utils/statusColors';

export function getProjectStatusPresentation(status: ProjectStatus): StatusOption<ProjectStatus> {
  return {
    value: status,
    label: PROJECT_STATUS_LABEL[status],
    dotClassName: PROJECT_STATUS_DOT[status],
  };
}

export const PROJECT_STATUS_OPTIONS = (Object.keys(PROJECT_STATUS_DOT) as ProjectStatus[]).map(
  getProjectStatusPresentation
);
