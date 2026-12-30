import { Badge } from '@/components/ui/badge';
import { X } from 'lucide-react';
import { Tag } from '@/types/tag';

interface TagBadgeProps {
  tag: Tag;
  icon?: React.ReactNode;
  onRemove?: () => void;
  removable?: boolean;
  disabled?: boolean;
}

export function TagBadge({ tag, icon, onRemove, removable = false, disabled }: TagBadgeProps) {
  return (
    <Badge
      variant="secondary"
      size="sm"
      className={
        icon
          ? 'text-foreground max-w-full gap-1 font-medium'
          : 'text-foreground cursor-default gap-1 rounded-md text-center font-medium'
      }
      style={{
        backgroundColor: `${tag.color}20`,
        borderColor: `${tag.color}80`,
      }}
    >
      {icon}
      <span className="wrap-anywhere">{tag.name}</span>
      {removable && onRemove && (
        <button
          type="button"
          disabled={disabled}
          data-close-button
          onClick={e => {
            e.stopPropagation();
            onRemove();
          }}
          className="-mr-0.5 ml-0.5 inline-flex items-center justify-center rounded-sm hover:bg-black/10 dark:hover:bg-white/10"
          aria-label={`Remove ${tag.name} tag`}
        >
          <X className="size-3" />
        </button>
      )}
    </Badge>
  );
}
