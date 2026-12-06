import type { RefObject } from 'react';
import { COLORING_BOOK_STATUS_DOT, getColoringBookStatusLabel } from '@/utils/statusColors';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { StatusSelect } from '@/components/shared/StatusSelect';
import { COLORING_BOOK_STATUS_OPTIONS } from '@/constants/coloringBookMetadata';
import type { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { Section } from './ColoringBookFormPrimitives';
import type { ColoringBookFieldSectionProps } from './coloringBookFormTypes';

const STATUS_OPTIONS = COLORING_BOOK_STATUS_OPTIONS.map(option => ({
  ...option,
  dotClassName: COLORING_BOOK_STATUS_DOT[option.value],
}));

export function ColoringBookStatusFields({
  values,
  triggerRef,
  isSubmitting,
  setField,
  completionDateHint,
}: ColoringBookFieldSectionProps & {
  completionDateHint?: boolean;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <Section label="Status">
      <div className="space-y-4">
        <Select
          value={values.status}
          onValueChange={value => setField('status', value as ColoringBooksStatusOptions)}
          disabled={isSubmitting}
        >
          <StatusSelect
            ref={triggerRef}
            id="coloring-status"
            aria-label="Status"
            options={STATUS_OPTIONS}
            current={{
              value: values.status,
              label: getColoringBookStatusLabel(values.status),
              dotClassName: COLORING_BOOK_STATUS_DOT[values.status],
            }}
          />
        </Select>

        {completionDateHint && (
          <p className="text-muted-foreground text-sm">
            Remove the completion date to change the status.
          </p>
        )}
        <div className="flex min-h-11 items-center gap-3">
          <Checkbox
            id="coloring-is-mystery"
            checked={values.isMystery}
            onCheckedChange={checked => setField('isMystery', checked === true)}
            disabled={isSubmitting}
          />
          <Label htmlFor="coloring-is-mystery">Mystery coloring book?</Label>
        </div>
      </div>
    </Section>
  );
}
