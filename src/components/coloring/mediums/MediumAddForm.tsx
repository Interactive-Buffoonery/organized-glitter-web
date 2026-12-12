import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { showUserReportDialog } from '@/components/FeedbackDialogStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ColoringMediumTypeOptions,
  type ColoringMediumFormValues,
  type ColoringMediumType,
} from '@/types/coloringMedium';
import { MEDIUM_TYPE_LABELS, mediumCopy } from './mediumCopy';

const copy = mediumCopy.form;

const emptyValues: ColoringMediumFormValues = {
  name: '',
  type: ColoringMediumTypeOptions.colored_pencil,
  brand: '',
  colorCount: '',
  notes: '',
};

/** Quick shows name and type; full adds brand, color count and notes. */
export function MediumAddForm({
  fields,
  initialValues,
  submitLabel = copy.addAndUse,
  isSaving,
  autoFocus = false,
  onSubmit,
  onCancel,
}: {
  fields: 'quick' | 'full';
  initialValues?: Partial<ColoringMediumFormValues>;
  submitLabel?: string;
  isSaving: boolean;
  autoFocus?: boolean;
  onSubmit: (values: ColoringMediumFormValues) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [values, setValues] = useState({ ...emptyValues, ...initialValues });
  const field = (name: keyof ColoringMediumFormValues) => ({
    id: `${id}-${name}`,
    value: values[name],
    disabled: isSaving,
    onChange: (event: { target: { value: string } }) =>
      setValues(current => ({ ...current, [name]: event.target.value })),
  });
  const canSubmit = values.name.trim().length > 0 && !isSaving;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (canSubmit) onSubmit(values);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={`${id}-name`}>{copy.name}</Label>
        <Input
          {...field('name')}
          placeholder={copy.namePlaceholder}
          autoComplete="off"
          autoFocus={autoFocus}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-type`}>{copy.type}</Label>
        <Select
          value={values.type}
          onValueChange={type =>
            setValues(current => ({ ...current, type: type as ColoringMediumType }))
          }
          disabled={isSaving}
        >
          <SelectTrigger id={`${id}-type`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.values(ColoringMediumTypeOptions).map(type => (
              <SelectItem key={type} value={type}>
                {MEDIUM_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-muted-foreground text-sm">
          {copy.missingType}{' '}
          <button
            type="button"
            onClick={() =>
              showUserReportDialog({
                title: copy.askForTypeTitle,
                subtitle: copy.askForTypeSubtitle,
                currentPage: 'Coloring mediums - Add form',
              })
            }
            className="text-foreground decoration-primary/50 hover:decoration-primary focus-visible:ring-ring/50 font-medium underline decoration-2 underline-offset-4 focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:outline-none"
          >
            {copy.askForType}
          </button>
        </p>
      </div>
      {fields === 'full' && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor={`${id}-brand`}>{copy.brand}</Label>
              <Input {...field('brand')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-colorCount`}>{copy.colorCount}</Label>
              <Input {...field('colorCount')} type="number" min="0" inputMode="numeric" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-notes`}>{copy.notes}</Label>
            <Input {...field('notes')} placeholder={copy.notesPlaceholder} />
          </div>
        </>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {copy.cancel}
          </Button>
        )}
        <Button type="submit" disabled={!canSubmit}>
          {isSaving && <Loader2 className="mr-2 size-4 animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
