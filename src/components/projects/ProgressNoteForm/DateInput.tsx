import React from 'react';
import { DateField } from '@/components/ui/date-field';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface DateInputProps {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  error?: string;
}

export const DateInput: React.FC<DateInputProps> = ({ value, disabled, onChange, error }) => {
  const id = React.useId();
  const errorId = `${id}-error`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Date</Label>
      <DateField
        id={id}
        value={value}
        onChange={onChange}
        calendarLabel="progress note date"
        className="w-full"
        inputClassName={cn(error && 'border-red-500')}
        disabled={disabled}
        required
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-500">
          {error}
        </p>
      )}
    </div>
  );
};
