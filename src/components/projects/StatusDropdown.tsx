import type { RefObject } from 'react';
import type { ProjectStatus } from '@/types/project';
import { Select } from '@/components/ui/select';
import { StatusSelect } from '@/components/shared/StatusSelect';
import { useAriaDisabledSelect } from '@/hooks/useAriaDisabledSelect';
import { PROJECT_STATUS_DOT } from '@/utils/statusColors';

interface StatusDropdownProps {
  currentStatus: ProjectStatus;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  onStatusChange: (status: ProjectStatus) => void;
  variant?: 'default' | 'pill';
  disabled?: boolean;
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  wishlist: 'Wishlist',
  purchased: 'Purchased - Not Received',
  stash: 'In Stash',
  kitted: 'Kitted Up, Not Started',
  progress: 'In Progress',
  onhold: 'On Hold',
  completed: 'Completed',
  archived: 'Archived',
  destashed: 'Destashed',
};

const STATUS_OPTIONS = (Object.keys(STATUS_LABELS) as ProjectStatus[]).map(value => ({
  value,
  label: STATUS_LABELS[value],
  dotClassName: PROJECT_STATUS_DOT[value],
}));

const StatusDropdown = ({
  currentStatus,
  triggerRef,
  onStatusChange,
  variant = 'default',
  disabled = false,
}: StatusDropdownProps) => {
  const { selectProps, triggerProps } = useAriaDisabledSelect(disabled, onStatusChange);

  return (
    <Select {...selectProps} value={currentStatus}>
      <StatusSelect
        {...triggerProps}
        ref={triggerRef}
        options={STATUS_OPTIONS}
        current={{
          value: currentStatus,
          label: STATUS_LABELS[currentStatus],
          dotClassName: PROJECT_STATUS_DOT[currentStatus],
        }}
        compact={variant === 'pill'}
        aria-label="Change project status"
      />
    </Select>
  );
};

export default StatusDropdown;
