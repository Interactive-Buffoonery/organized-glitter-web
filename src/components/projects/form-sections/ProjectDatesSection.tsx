import { DateField } from '@/components/ui/date-field';
import { Label } from '@/components/ui/label';
import type { ProjectFormFieldErrors } from '@/schemas/project.schema';
import type { ProjectFormValues } from '@/types/project';
import { FieldError, Section } from './ProjectFormSectionPrimitives';
import { getErrorId } from './projectFormSectionUtils';

const DATE_FIELDS = [
  ['datePurchased', 'Purchased'],
  ['dateReceived', 'Received'],
  ['dateStarted', 'Started'],
  ['dateCompleted', 'Completed'],
] as const;

interface ProjectDatesSectionProps {
  formData: ProjectFormValues;
  isSubmitting: boolean;
  fieldErrors: ProjectFormFieldErrors;
  onDateChange: (field: keyof ProjectFormValues, value: string) => void;
}

export const ProjectDatesSection = ({
  formData,
  isSubmitting,
  fieldErrors,
  onDateChange,
}: ProjectDatesSectionProps) => (
  <Section label="Dates">
    <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
      {DATE_FIELDS.map(([field, label]) => (
        <div key={field} className="space-y-2">
          <Label htmlFor={field} className="text-foreground text-sm font-medium">
            {label}
          </Label>
          <DateField
            inputClassName="min-h-11"
            id={field}
            value={formData[field] || ''}
            onChange={value => onDateChange(field, value)}
            calendarLabel={`date ${label.toLowerCase()}`}
            clearable
            disabled={isSubmitting}
            aria-invalid={fieldErrors[field] ? 'true' : 'false'}
            aria-describedby={fieldErrors[field] ? getErrorId(field) : undefined}
          />
          {field === 'dateCompleted' &&
            (formData.status === 'archived' || formData.status === 'destashed') && (
              <p className="text-muted-foreground text-xs">
                Adding a completion date keeps this project {formData.status}.
              </p>
            )}
          <FieldError field={field} message={fieldErrors[field]} />
        </div>
      ))}
    </div>
  </Section>
);
