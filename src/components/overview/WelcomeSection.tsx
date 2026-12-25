import { CompactHomeLink } from '@/components/layout/CompactHomeLink';
import { mobile } from '@/preview/mobile';
import { memo, useEffect, useMemo, useState } from 'react';
import { LatestUpdates } from './LatestUpdates';
import { AddItemMenu } from '@/components/layout/AddItemMenu';
import { useMobileDevice } from '@/hooks/use-mobile';
import type { UseEnabledVerticalsResult } from '@/hooks/useEnabledVerticals';
import { Skeleton } from '@/components/ui/skeleton';

interface WelcomeSectionProps {
  userId?: string;
  displayName: string;
  verticals: UseEnabledVerticalsResult;
  isLoadingProfile?: boolean;
}

function formatToday() {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());
}

function WelcomeSectionComponent({
  userId,
  displayName,
  verticals,
  isLoadingProfile = false,
}: WelcomeSectionProps) {
  const { isMobile } = useMobileDevice();
  // First name for the H1: full displayName if it's a single token, otherwise first token.
  const firstName = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return '';
    return trimmed.split(/\s+/)[0];
  }, [displayName]);

  const [todayLabel, setTodayLabel] = useState(formatToday);
  useEffect(() => {
    const update = () => setTodayLabel(formatToday());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return (
    <header className="flex flex-wrap items-center gap-2 sm:gap-3 lg:gap-5">
      <CompactHomeLink />
      <div className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
        <h1 className="font-handwritten text-foreground text-[clamp(1.35rem,6.5vw,1.875rem)] leading-tight tracking-tight md:text-4xl">
          Welcome back,{' '}
          {isLoadingProfile ? (
            <Skeleton className="inline-block h-9 w-32 align-middle" />
          ) : (
            firstName || 'friend'
          )}
        </h1>
        <p className="text-muted-foreground text-sm">{todayLabel}</p>
      </div>
      <div className="ml-auto flex items-center gap-4 empty:hidden max-sm:contents">
        {userId && <LatestUpdates userId={userId} />}
        <AddItemMenu placement={isMobile || mobile ? 'header' : 'overview'} verticals={verticals} />
      </div>
    </header>
  );
}

export const WelcomeSection = memo(WelcomeSectionComponent);
