import type { Ref } from 'react';
import { focusWhenRootInteractive } from '@/utils/focusWhenRootInteractive';
import type { UseColoringPageLifecycleDatesResult } from '@/hooks/coloring/useColoringPageLifecycleDates';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Label } from '@/components/ui/label';

interface PageLifecycleDateFieldProps {
  id: string;
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  value: string;
  draft: string;
  onDraftChange: (value: string) => void;
  onSave: () => void;
  onClear: () => void;
  disabled?: boolean;
}

function PageLifecycleDateField({
  id,
  inputRef,
  label,
  value,
  draft,
  onDraftChange,
  onSave,
  onClear,
  disabled = false,
}: PageLifecycleDateFieldProps) {
  const canSave = draft !== value;
  const canClear = value !== '';

  return (
    <div className="space-y-2" role="group" aria-label={label}>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-col gap-1">
        <DateField
          id={id}
          ref={inputRef}
          inputClassName="min-h-11 pl-1.5 pr-12 text-base"
          value={draft}
          onChange={onDraftChange}
          calendarLabel={`${label.toLowerCase()} date`}
          disabled={disabled}
        />
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            variant="link"
            className="px-1"
            size="sm"
            onClick={onSave}
            disabled={disabled || !canSave}
          >
            Save
          </Button>
          {canClear ? (
            <Button
              type="button"
              variant="ghost"
              className="px-1"
              size="sm"
              onClick={onClear}
              disabled={disabled}
            >
              Clear
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ColoringPageLifecycleDateSection({
  dates,
  focusField,
}: {
  dates: UseColoringPageLifecycleDatesResult;
  focusField: 'startedAt' | 'completedAt';
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.75rem),1fr))] gap-2">
      <PageLifecycleDateField
        id="coloring-page-started-at"
        label="Started"
        inputRef={focusField === 'startedAt' ? focusWhenRootInteractive : undefined}
        value={dates.startedAtValue}
        draft={dates.startedAtDraft}
        onDraftChange={dates.setStartedAtDraft}
        onSave={dates.saveStartedAt}
        onClear={dates.clearStartedAt}
        disabled={dates.isPending}
      />
      <PageLifecycleDateField
        id="coloring-page-completed-at"
        label="Finished"
        inputRef={focusField === 'completedAt' ? focusWhenRootInteractive : undefined}
        value={dates.completedAtValue}
        draft={dates.completedAtDraft}
        onDraftChange={dates.setCompletedAtDraft}
        onSave={dates.saveCompletedAt}
        onClear={dates.clearCompletedAt}
        disabled={dates.isPending}
      />
    </div>
  );
}
