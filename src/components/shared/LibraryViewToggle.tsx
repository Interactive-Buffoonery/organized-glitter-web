import { Grid2X2, List, Table } from 'lucide-react';
import SegmentedControl from '@/components/shared/SegmentedControl';

type LibraryViewType = 'grid' | 'list' | 'table';

interface LibraryViewToggleProps {
  activeView: LibraryViewType;
  onViewChange: (view: LibraryViewType) => void;
}

const viewOptions = [
  { value: 'grid' as const, label: 'Grid', icon: Grid2X2 },
  { value: 'list' as const, label: 'List', icon: List },
  { value: 'table' as const, label: 'Table', icon: Table },
];

export default function LibraryViewToggle({ activeView, onViewChange }: LibraryViewToggleProps) {
  return (
    <SegmentedControl
      variant="glass"
      ariaLabel="Library view"
      className="ml-auto w-auto shrink-0"
      buttonClassName="flex-none"
      value={activeView}
      options={viewOptions}
      onValueChange={onViewChange}
    />
  );
}
