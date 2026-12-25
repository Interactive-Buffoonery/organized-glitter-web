import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface OptionType {
  label: string;
  value: string;
}

interface FilterDropdownProps {
  label: string;
  options: OptionType[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

const FilterDropdown = React.memo(
  ({ label, options, value, onChange, placeholder }: FilterDropdownProps) => {
    return (
      <div className="space-y-2">
        <h3 className="text-sm font-medium">{label}</h3>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger className="bg-background dark:text-foreground w-full" aria-label={label}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent className="bg-popover text-popover-foreground" position="popper">
            <SelectItem value="all">{placeholder}</SelectItem>
            {options.map(option => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
);

export default FilterDropdown;
