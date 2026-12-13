import { memo, useMemo } from 'react';
import { AddItemMenu } from '@/components/layout/AddItemMenu';
import { useMobileDevice } from '@/hooks/use-mobile';
import type { UseEnabledVerticalsResult } from '@/hooks/useEnabledVerticals';
import { Skeleton } from '@/components/ui/skeleton';

interface WelcomeSectionProps {
  displayName: string;
  verticals: UseEnabledVerticalsResult;
  isLoadingProfile?: boolean;
}

function WelcomeSectionComponent({
  displayName,
  verticals,
  isLoadingProfile = false,
}: WelcomeSectionProps) {
  const { isMobile, isTablet } = useMobileDevice();
  // First name for the H1: full displayName if it's a single token, otherwise first token.
  const firstName = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return '';
    return trimmed.split(/\s+/)[0];
  }, [displayName]);

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(
        new Date()
      ),
    []
  );

  return (
    <header className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-handwritten text-foreground text-3xl leading-tight tracking-tight md:text-4xl">
          Welcome back,{' '}
          {isLoadingProfile ? (
            <Skeleton className="inline-block h-9 w-32 align-middle" />
          ) : (
            firstName || 'friend'
          )}
        </h1>
        <p className="text-muted-foreground text-sm">{todayLabel}</p>
      </div>
      <AddItemMenu
        placement="overview"
        verticals={verticals}
        showTrigger={!isMobile && !isTablet}
      />
    </header>
  );
}

export const WelcomeSection = memo(WelcomeSectionComponent);
