import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export const SortIndicator = ({
  active,
  direction,
}: {
  active: boolean;
  direction: 'asc' | 'desc';
}) => {
  if (!active) return <ArrowUpDown className="text-muted-foreground size-4" aria-hidden="true" />;
  if (direction === 'asc') return <ArrowUp className="size-4" aria-hidden="true" />;
  return <ArrowDown className="size-4" aria-hidden="true" />;
};
