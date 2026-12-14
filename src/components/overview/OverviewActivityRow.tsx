import { cn } from '@/lib/utils';
import { QuickLog } from '@/preview/QuickLog';
import { useState } from 'react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Image as ImageIcon } from 'lucide-react';
import { createSearchParams, Link } from 'react-router-dom';
import { OVERVIEW_PATH } from '@/pages/coloringBookNavigation';

import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';

interface OverviewActivityRowProps {
  item: OverviewFeedItem;
  featured?: boolean;
}

export function OverviewActivityRow({ item, featured }: OverviewActivityRowProps) {
  const [loadedThumbnail, setLoadedThumbnail] = useState<string | null>(null);
  const thumbnailReady = Boolean(item.thumbnailUrl && loadedThumbnail === item.thumbnailUrl);
  const isDiamondProject = item.kind === 'diamond-project';

  return (
    <li className="border-border/60 @container/activity flex items-center gap-2 border-b last:border-b-0">
      <Link
        to={
          item.kind === 'coloring-page'
            ? {
                pathname: item.href,
                search: createSearchParams({ returnTo: OVERVIEW_PATH }).toString(),
              }
            : item.href
        }
        className="group hover:bg-background/35 focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-3 transition-colors focus-visible:ring-[3px] focus-visible:outline-none @min-[32rem]/activity:gap-3.5"
        id={`overview-item-${item.key}`}
        state={isDiamondProject ? { from: 'overview' } : undefined}
      >
        <span
          className={cn(
            'bg-muted relative block size-[46px] shrink-0 overflow-hidden rounded-lg',
            featured
              ? '@min-[32rem]/activity:h-27 @min-[32rem]/activity:w-36'
              : '@min-[32rem]/activity:size-18'
          )}
        >
          {!thumbnailReady && (
            <span className="text-muted-foreground flex size-full items-center justify-center">
              <ImageIcon aria-hidden="true" className="size-5" />
            </span>
          )}
          {item.thumbnailUrl && (
            <PrivateFileImage
              src={item.thumbnailUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover"
              style={{ visibility: thumbnailReady ? undefined : 'hidden' }}
              onLoad={() => setLoadedThumbnail(item.thumbnailUrl)}
              onError={() => setLoadedThumbnail(null)}
            />
          )}
        </span>

        <span className="min-w-0">
          <span className="text-foreground group-hover:text-primary line-clamp-2 text-[15px] leading-tight font-bold wrap-anywhere transition-colors @min-[32rem]/activity:text-base">
            {item.title}
          </span>
          <span className="text-muted-foreground mt-1 line-clamp-2 text-[13px] leading-snug wrap-anywhere">
            {item.subtitle}
          </span>
          <span className="text-muted-foreground mt-1 block text-[13px] leading-snug">
            {item.activityLabel}
          </span>
        </span>
      </Link>
      <QuickLog item={item} />
    </li>
  );
}
