import { ChevronRight, Download, Heart } from 'lucide-react';
import { Link } from 'react-router-dom';

import { showUserReportDialog } from '@/components/FeedbackDialogStore';
import { GemsFlowBetaBadge } from '@/components/profile/data-tab/GemsFlowBetaBadge';
import { betaFeature } from '@/lib/releaseFeatures';
import { GlassPanel } from '@/components/ui/glass-panel';
import { Skeleton } from '@/components/ui/skeleton';
import type { OverviewSnapshot } from '@/services/pocketbase/overview.service';

interface OverviewRightRailProps {
  snapshot: OverviewSnapshot;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  isLoading: boolean;
}

export function OverviewRightRail({
  snapshot,
  canUseDiamond,
  canUseColoring,
  isLoading,
}: OverviewRightRailProps) {
  const snapshotGroups = [
    {
      title: 'In progress',
      diamond: snapshot.diamondActiveCount,
      coloring: snapshot.coloringPageInProgressCount,
    },
    {
      title: 'Completed this month',
      diamond: snapshot.diamondCompletedThisMonthCount,
      coloring: snapshot.coloringPageCompletedThisMonthCount,
    },
  ];

  return (
    <GlassPanel
      role="complementary"
      aria-labelledby="overview-snapshot-heading"
      className="self-start p-5 sm:p-6"
    >
      <section aria-labelledby="overview-snapshot-heading">
        <h2
          id="overview-snapshot-heading"
          className="text-foreground text-base font-semibold tracking-tight"
        >
          Library snapshot
        </h2>
        <div className="mt-5 space-y-4">
          {snapshotGroups.map(group => (
            <div key={group.title}>
              <h3 className="text-foreground pt-3 text-sm font-semibold">{group.title}</h3>
              <dl className="divide-border/60 divide-y">
                {[
                  { label: 'Diamond painting', value: group.diamond, enabled: canUseDiamond },
                  { label: 'Coloring pages', value: group.coloring, enabled: canUseColoring },
                ]
                  .filter(row => row.enabled)
                  .map(row => (
                    <div key={row.label} className="flex items-center justify-between gap-4 py-3">
                      <dt className="text-muted-foreground text-sm">{row.label}</dt>
                      <dd>
                        {isLoading ? (
                          <Skeleton className="h-5 w-8" />
                        ) : (
                          <span className="text-foreground text-base font-semibold tabular-nums">
                            {row.value}
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      <Link
        to="/profile?tab=data"
        className="bg-primary/10 text-primary hover:bg-primary/15 focus-visible:ring-ring mt-5 flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <Download aria-hidden="true" className="size-5 shrink-0" />
        <span className="flex-1">
          Import content from other apps and spreadsheets
          {betaFeature('og-gemsflow-import') && (
            <span className="text-foreground mt-1 flex items-center gap-1.5 text-sm">
              GemsFlow <GemsFlowBetaBadge />
            </span>
          )}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
      </Link>

      <div className="border-border/60 mt-7 border-t pt-6">
        <div className="flex gap-3">
          <Heart
            aria-hidden="true"
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
            strokeWidth={1.75}
          />
          <div className="max-w-prose min-w-0">
            <p className="text-muted-foreground text-sm leading-relaxed text-pretty">
              Thank you for being part of Organized Glitter, I am SO glad to have you here. If you
              have any feedback or bug reports to share,{' '}
              <button
                type="button"
                onClick={() =>
                  showUserReportDialog({
                    title: 'Share your feedback',
                    subtitle: "We'd love to hear your thoughts about Organized Glitter!",
                    currentPage: 'Overview - Right Rail',
                  })
                }
                className="text-foreground decoration-primary/50 hover:decoration-primary focus-visible:ring-ring/50 inline font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:outline-none"
              >
                please send me a message
                <span aria-hidden="true" className="inline-block no-underline">
                  .
                </span>
              </button>{' '}
              Happy crafting!
            </p>
          </div>
        </div>

        <div className="mt-8 flex justify-end pr-8">
          <div className="origin-center -rotate-[4deg] text-center">
            <p className="font-handwritten text-foreground text-[30px] leading-none italic">
              ~ Sarah
            </p>
            <svg
              aria-hidden="true"
              className="text-primary/55 mt-1 h-3 w-24"
              viewBox="0 0 96 12"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M2 8C8 5 14 5 20 8C26 11 32 11 38 8C44 5 50 5 56 8C62 11 68 11 74 8C80 5 86 5 94 8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </GlassPanel>
  );
}
