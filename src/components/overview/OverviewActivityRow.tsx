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
    <li
      className={cn(
        'relative flex items-center gap-2',
        featured
          ? 'bg-card/60 rounded-2xl border p-3 sm:p-4'
          : 'border-border/60 border-b last:border-b-0'
      )}
    >
      <Link
        to={
          item.kind === 'coloring-page'
            ? {
                pathname: item.href,
                search: createSearchParams({ returnTo: OVERVIEW_PATH }).toString(),
              }
            : item.href
        }
        className={cn(
          'group hover:bg-background/35 focus-visible:ring-ring/50 grid min-w-0 flex-1 items-center gap-x-3 gap-y-1 rounded-lg py-2 transition-colors focus-visible:ring-[3px] focus-visible:outline-none',
          featured
            ? 'grid-cols-[36%_minmax(0,1fr)] pb-14'
            : 'grid-cols-[3.5rem_minmax(0,1fr)] @min-[36rem]/activity:grid-cols-[3.5rem_minmax(0,1fr)_8rem]'
        )}
        id={`overview-item-${item.key}`}
        state={isDiamondProject ? { from: 'overview' } : undefined}
      >
        <span className="contents">
          <span
            className={cn(
              'bg-muted relative block overflow-hidden rounded-lg',
              featured
                ? 'row-span-2 aspect-[4/3] w-full translate-y-6 self-center'
                : 'row-span-2 size-14 @min-[36rem]/activity:row-span-1'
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
            <span
              className={cn(
                'text-foreground group-hover:text-primary line-clamp-2 font-semibold wrap-anywhere transition-colors',
                featured ? 'text-lg leading-tight sm:text-xl' : 'text-sm'
              )}
            >
              {item.title}
            </span>
            <span className="text-muted-foreground mt-1 block truncate text-xs">
              {item.subtitle}
            </span>
          </span>
        </span>

        <span className="text-muted-foreground col-start-2 text-xs @min-[36rem]/activity:col-start-3 @min-[36rem]/activity:text-sm">
          {item.activityLabel}
        </span>
      </Link>
      <div className={featured ? 'absolute bottom-3 left-[calc(36%+16px)]' : undefined}>
        <QuickLog item={item} />
      </div>
    </li>
  );
}
