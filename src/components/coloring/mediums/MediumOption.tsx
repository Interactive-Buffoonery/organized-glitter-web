import { useId } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { ColoringMediumRecord } from '@/types/coloringMedium';

/** One medium as a toggle chip (inline) or a checkbox row (full list). */
export function MediumOption({
  medium,
  variant,
  checked,
  disabled,
  onToggle,
}: {
  medium: ColoringMediumRecord;
  variant: 'chip' | 'row';
  checked: boolean;
  disabled?: boolean;
  onToggle: (mediumId: string) => void;
}) {
  const id = useId();
  // aria-disabled keeps the focused option focused while a save runs.
  const toggle = () => {
    if (!disabled) onToggle(medium.id);
  };
  if (variant === 'chip') {
    return (
      <Button
        type="button"
        size="sm"
        variant={checked ? 'secondary' : 'outline'}
        aria-pressed={checked}
        aria-disabled={disabled || undefined}
        onClick={toggle}
        className="h-auto min-h-9 max-w-full rounded-full whitespace-normal aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      >
        {checked && <Check className="text-primary size-4" aria-hidden="true" />}
        {medium.name}
      </Button>
    );
  }
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Checkbox
        id={id}
        checked={checked}
        aria-disabled={disabled || undefined}
        onCheckedChange={toggle}
        className="size-5 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      />
      <Label htmlFor={id} className="flex-1 cursor-pointer py-2 text-base font-normal">
        {medium.name}
      </Label>
    </div>
  );
}
