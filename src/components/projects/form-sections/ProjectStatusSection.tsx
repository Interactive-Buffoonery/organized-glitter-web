import type { RefObject } from 'react';
import { PROJECT_STATUS_DOT } from '@/utils/statusColors';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { StatusSelect } from '@/components/shared/StatusSelect';
import type { ProjectFormFieldErrors } from '@/schemas/project.schema';
import type { ProjectFormValues, ProjectStatus } from '@/types/project';
import { FieldError, Section, type ProjectFormFieldChange } from './ProjectFormSectionPrimitives';

const STATUS_LABELS: Record<ProjectStatus, string> = {
  wishlist: 'Wishlist',
  purchased: 'Purchased',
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

interface ProjectStatusSectionProps {
  formData: ProjectFormValues;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  isSubmitting: boolean;
  fieldErrors: ProjectFormFieldErrors;
  onFieldChange: ProjectFormFieldChange;
  completionDateHint?: boolean;
}

export const ProjectStatusSection = ({
  formData,
  triggerRef,
  isSubmitting,
  fieldErrors,
  onFieldChange,
  completionDateHint,
}: ProjectStatusSectionProps) => (
  <Section label="Status">
    <Label htmlFor="status" className="sr-only">
      Status
    </Label>
    <Select
      value={formData.status || 'wishlist'}
      onValueChange={value => onFieldChange('status', value as ProjectStatus)}
      disabled={isSubmitting}
    >
      <StatusSelect
        ref={triggerRef}
        id="status"
        aria-label="Status"
        options={STATUS_OPTIONS}
        current={{
          value: formData.status || 'wishlist',
          label: STATUS_LABELS[formData.status || 'wishlist'],
          dotClassName: PROJECT_STATUS_DOT[formData.status || 'wishlist'],
        }}
      />
    </Select>
    {completionDateHint && (
      <p className="text-muted-foreground text-sm">
        Remove the completion date to change the status.
      </p>
    )}
    <FieldError field="status" message={fieldErrors.status} />
  </Section>
);
