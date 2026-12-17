import { useId } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const orders = {
  date: { desc: 'Newest first', asc: 'Oldest first' },
  text: { asc: 'A → Z', desc: 'Z → A' },
  width: { desc: 'Largest first', asc: 'Smallest first' },
  status: { asc: 'Standard', desc: 'Reverse' },
  progress: { desc: 'Most first', asc: 'Least first' },
};

type Direction = 'asc' | 'desc';
export type FieldOption<T> = { value: T; label: string; order: keyof typeof orders };

export function CompactSort<T extends string>({
  options,
  field,
  direction,
  onChange,
}: {
  options: readonly FieldOption<T>[];
  field: T;
  direction: Direction;
  onChange: (field: T, direction: Direction) => void;
}) {
  const id = useId();
  const selected = options.find(option => option.value === field);
  const labels = orders[selected?.order ?? 'text'];
  return (
    <div className="mx-4 space-y-2 border-t pt-4 pb-6">
      <label className="block text-sm font-semibold" htmlFor={id}>
        Sort by
      </label>
      <Select
        value={field}
        onValueChange={value => {
          const next = options.find(option => option.value === value);
          if (next)
            onChange(next.value, next.order === 'text' || next.order === 'status' ? 'asc' : 'desc');
        }}
      >
        <SelectTrigger id={id} className="min-h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          collisionPadding={8}
          className="max-h-[min(50dvh,var(--radix-select-content-available-height))]!"
        >
          {options.map(option => (
            <SelectItem className="min-h-11" key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Sort direction">
        {Object.entries(labels).map(([key, label]) => (
          <Button
            type="button"
            key={key}
            variant={direction === key ? 'default' : 'outline'}
            aria-pressed={direction === key}
            className="h-auto min-h-11 gap-1 px-1 whitespace-normal max-[360px]:text-xs"
            onClick={() => onChange(field, key === 'asc' ? 'asc' : 'desc')}
          >
            {direction === key && <Check aria-hidden />}
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
