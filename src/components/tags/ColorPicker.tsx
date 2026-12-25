import { TAG_COLOR_PALETTE } from '@/utils/ui/tagColors';
import { cn } from '@/lib/utils';

export const TAG_COLORS = TAG_COLOR_PALETTE.map(color => color.hex);

interface ColorSwatchButtonProps {
  color: string;
  selected: boolean;
  onSelect: (color: string) => void;
  disabled?: boolean;
}

function ColorSwatchButton({ color, selected, onSelect, disabled }: ColorSwatchButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'focus-visible:ring-ring size-8 rounded-full border-2 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
        selected ? 'border-foreground' : 'border-muted'
      )}
      style={{ backgroundColor: color }}
      onClick={() => onSelect(color)}
      disabled={disabled}
      aria-label={`Select color ${color}`}
      aria-pressed={selected}
    />
  );
}

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
}

export function ColorPicker({ value, onChange, disabled }: ColorPickerProps) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Tag color">
      {TAG_COLORS.map(color => (
        <ColorSwatchButton
          key={color}
          color={color}
          selected={value === color}
          onSelect={onChange}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
