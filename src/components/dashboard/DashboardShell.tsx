import { CompactLibrary } from '@/components/shared/CompactLibrary';
import { AddItemMenu } from '@/components/layout/AddItemMenu';
import { betaSite } from '@/constants/betaSite';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { PlusCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

import SegmentedControl, {
  type SegmentedControlOption,
} from '@/components/shared/SegmentedControl';
import { Button } from '@/components/ui/button';
export type DashboardMode = 'diamond' | 'coloring-books';

interface DashboardShellProps {
  activeMode: DashboardMode;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  onModeChange: (mode: DashboardMode) => void;
  children: ReactNode;
}

const DASHBOARD_OPTIONS: Array<SegmentedControlOption<DashboardMode>> = [
  { value: 'diamond', label: 'Diamond paintings' },
  { value: 'coloring-books', label: 'Coloring books' },
];

const getVisibleCraftOptions = (canUseDiamond: boolean, canUseColoring: boolean) =>
  DASHBOARD_OPTIONS.filter(option => {
    if (option.value === 'diamond') return canUseDiamond;
    return canUseColoring;
  });

export function DashboardShell({
  activeMode,
  canUseDiamond,
  canUseColoring,
  onModeChange,
  children,
}: DashboardShellProps) {
  const [status, setStatus] = useState<HTMLDivElement | null>(null);
  const { user } = useAuth();
  const verticals = useEnabledVerticals(user?.id);
  const craftOptions = getVisibleCraftOptions(canUseDiamond, canUseColoring);

  return (
    <div className="container mx-auto space-y-3 px-3 py-3 lg:space-y-8 lg:px-4 lg:py-8">
      <header className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-6">
          <div className="flex items-center gap-2 max-[360px]:gap-1 lg:gap-3">
            <Link
              to="/overview"
              aria-label={betaSite ? 'Organized Glitter Beta home' : 'Organized Glitter home'}
              className="focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-xl focus-visible:ring-2 focus-visible:outline-none lg:hidden"
            >
              <img src="/images/logo.png" alt="" className="size-9 object-contain" />
            </Link>
            <h1
              data-testid="library-page-heading"
              className="font-handwritten text-3xl leading-tight tracking-tight md:text-4xl"
            >
              Library
            </h1>
            <div ref={setStatus} className="min-w-0 flex-1 lg:hidden" />
            <div className="lg:hidden [body:has([data-bottom-nav-add])_&]:hidden">
              <AddItemMenu placement="header" verticals={verticals} />
            </div>
          </div>
          {craftOptions.length > 1 ? (
            <SegmentedControl
              value={activeMode}
              options={craftOptions}
              onValueChange={onModeChange}
              variant="solid"
              className="w-full sm:w-auto"
              buttonClassName="px-2 lg:px-4 whitespace-nowrap max-[360px]:text-xs"
            />
          ) : null}
        </div>
        <Button asChild size="sm" className="hidden min-h-11 lg:inline-flex">
          <Link to={activeMode === 'diamond' ? '/projects/new' : '/projects/new?craft=coloring'}>
            <PlusCircle className="mr-2 size-4" />
            {activeMode === 'diamond' ? 'New kit' : 'New book'}
          </Link>
        </Button>
      </header>

      <CompactLibrary
        status={status}
        userId={user?.id ?? ''}
        books={activeMode === 'coloring-books'}
      >
        {children}
      </CompactLibrary>
    </div>
  );
}
