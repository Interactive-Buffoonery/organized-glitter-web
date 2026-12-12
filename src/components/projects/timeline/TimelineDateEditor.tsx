import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { DialogTrigger } from '@/components/ui/dialog';
import { DetailSheet } from '@/components/shared/DetailSheet';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { normalizeDateFieldInput } from '@/components/ui/date-field-utils';
import { useUpdateProjectDatesSectionMutation } from '@/hooks/mutations/useProjectDetailMutations';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { formatDateInUserTimezone } from '@/utils/date/timezoneUtils';
import { cn } from '@/lib/utils';
import type { DateFieldKey } from '@/hooks/mutations/projectCommands';
import type { ProjectStatus } from '@/types/project';

interface TimelineDateEditorProps {
  dateKey: DateFieldKey;
  label: string;
  value: string | null | undefined;
  projectId: string;
  currentStatus?: ProjectStatus;
  isSet: boolean;
  formattedDisplay: { day: string; year?: number } | null;
  className?: string;
  emptyDisplay?: string;
  editorState: TimelineDateEditorState | null;
  onEditorStateChange: Dispatch<SetStateAction<TimelineDateEditorState | null>>;
}

export interface TimelineDateEditorState {
  projectId: string;
  dateKey: DateFieldKey;
  draft: string;
}

const TimelineDateEditor = ({
  dateKey,
  label,
  value,
  projectId,
  currentStatus,
  isSet,
  formattedDisplay,
  className,
  emptyDisplay = 'Not set',
  editorState,
  onEditorStateChange,
}: TimelineDateEditorProps) => {
  const userTimezone = useUserTimezone();
  const updateDates = useUpdateProjectDatesSectionMutation();
  const inputRef = useRef<HTMLInputElement>(null);

  const inputValue = value ? formatDateInUserTimezone(value, userTimezone, 'yyyy-MM-dd') : '';
  const open = editorState?.projectId === projectId && editorState.dateKey === dateKey;
  const draft = open ? editorState.draft : inputValue;

  const setDraft = (next: string) => {
    onEditorStateChange(current =>
      current?.projectId === projectId && current.dateKey === dateKey
        ? { ...current, draft: next }
        : current
    );
  };

  const handleOpenChange = (next: boolean) => {
    onEditorStateChange(current => {
      if (next) return { projectId, dateKey, draft: inputValue };
      return current?.projectId === projectId && current.dateKey === dateKey ? null : current;
    });
  };

  const submit = (nextValue: string | null) => {
    const normalizedValue = nextValue === null ? null : normalizeDateFieldInput(nextValue);
    const isClearOnEmpty = normalizedValue === null && !isSet;
    if (normalizedValue === inputValue || isClearOnEmpty) {
      handleOpenChange(false);
      return;
    }
    updateDates.mutate(
      { projectId, [dateKey]: normalizedValue },
      { onSuccess: () => handleOpenChange(false) }
    );
  };

  useEffect(() => {
    if (!open) return;

    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const dateLabel = [formattedDisplay?.day, formattedDisplay?.year].filter(Boolean).join(', ');
  const trigger = (
    <button
      type="button"
      aria-label={`Edit ${label} date: ${isSet ? dateLabel : emptyDisplay}`}
      className={cn(
        'cursor-pointer rounded-sm text-left transition-colors',
        'decoration-border underline-offset-4 hover:underline',
        'focus-visible:ring-primary/40 focus-visible:ring-2 focus-visible:outline-none',
        isSet
          ? 'text-foreground hover:text-foreground font-medium'
          : 'text-primary font-normal underline underline-offset-4',
        className
      )}
    >
      {isSet ? (
        <span className="whitespace-nowrap">
          {formattedDisplay?.day}
          {formattedDisplay?.year && `, ${formattedDisplay.year}`}
        </span>
      ) : (
        emptyDisplay
      )}
    </button>
  );

  const editor = (
    <>
      <div className="min-h-0 overflow-y-auto overscroll-contain py-2">
        <DateField
          ref={inputRef}
          aria-label={`${label} date`}
          value={draft}
          onChange={setDraft}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submit(draft);
            }
          }}
          calendarLabel={`${label.toLowerCase()} date`}
          calendarPlacement="inline"
          disabled={updateDates.isPending}
          inputClassName="text-sm"
        />
        {(currentStatus === 'archived' || currentStatus === 'destashed') &&
          dateKey === 'dateCompleted' && (
            <p className="text-muted-foreground mt-2 text-xs">
              Adding a completion date keeps this project {currentStatus}.
            </p>
          )}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 py-3">
        {!isSet && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11"
            disabled={updateDates.isPending}
            onClick={() => submit(formatDateInUserTimezone(new Date(), userTimezone, 'yyyy-MM-dd'))}
          >
            Today
          </Button>
        )}
        {isSet && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => submit(null)}
            disabled={updateDates.isPending}
            className="text-muted-foreground hover:text-foreground min-h-11"
          >
            Clear
          </Button>
        )}
        <Button
          type="button"
          variant="default"
          className="min-h-11"
          size="sm"
          onClick={() => submit(draft)}
          disabled={updateDates.isPending || draft === inputValue}
        >
          Save
        </Button>
      </div>
    </>
  );

  return (
    <DetailSheet
      open={open}
      onOpenChange={handleOpenChange}
      trigger={<DialogTrigger asChild>{trigger}</DialogTrigger>}
      title={label}
      description="Choose a date, then save it."
    >
      {editor}
    </DetailSheet>
  );
};

export default TimelineDateEditor;
