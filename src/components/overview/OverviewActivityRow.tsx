import { cn } from '@/lib/utils';
import { QuickLog } from '@/preview/QuickLog';
import { useContext, useRef, useState, type ReactNode, type Ref } from 'react';
import { HomeRowActions, type LogMode } from './HomeRowActions';
import { HomeActions } from '@/features/overview/useHomeActions';
import { feedback } from '@/preview/mobile';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Image as ImageIcon } from 'lucide-react';
import { createSearchParams, Link } from 'react-router-dom';
import { OVERVIEW_PATH } from '@/pages/coloringBookNavigation';

import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';

interface OverviewActivityRowProps {
  item: OverviewFeedItem;
  rowRef?: Ref<HTMLLIElement>;
  dragging?: boolean;
  grip?: ReactNode;
  order?: string[];
}

export function OverviewActivityRow({
  item,
  rowRef,
  dragging,
  grip,
  order,
}: OverviewActivityRowProps) {
  const [loadedThumbnail, setLoadedThumbnail] = useState<string | null>(null);
  const thumbnailReady = Boolean(item.thumbnailUrl && loadedThumbnail === item.thumbnailUrl);
  const isDiamondProject = item.kind === 'diamond-project';

  const actions = useContext(HomeActions);
  const reveal = actions?.reveal;
  const revealed = reveal?.key === item.key;
  const [mode, setMode] = useState<LogMode | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const suppress = useRef(false);
  const openLog = (next: LogMode) => {
    actions?.setReveal(null);
    setMode(next);
  };
  return (
    <li
      ref={rowRef}
      className={cn(
        'border-border/60 @container/activity flex items-center gap-1 border-b last:border-b-0',
        dragging && 'bg-card rounded-xl shadow-lg'
      )}
      onKeyDown={event => {
        if (event.key === 'Escape') actions?.setReveal(null);
      }}
    >
      {grip && <span className={revealed || order ? 'hidden' : 'contents'}>{grip}</span>}
      <Link
        draggable={false}
        onPointerDown={event => {
          suppress.current = false;
          if (!actions || order || !event.isPrimary || event.button !== 0) return;
          start.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          const origin = start.current;
          if (
            !origin ||
            !event.isPrimary ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
          )
            return;
          const dx = event.clientX - origin.x;
          if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(event.clientY - origin.y) * 1.5) {
            event.currentTarget.style.translate = Math.max(-36, Math.min(36, dx * 0.5)) + 'px';
          }
        }}
        onPointerCancel={event => {
          event.currentTarget.style.translate = '';
          start.current = null;
        }}
        onPointerUp={event => {
          if (!event.isPrimary) return;
          event.currentTarget.style.translate = '';
          const origin = start.current;
          start.current = null;
          if (!origin) return;
          const dx = event.clientX - origin.x;
          const dy = event.clientY - origin.y;
          if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            suppress.current = true;
            const side = dx > 0 ? 'manage' : 'log';
            actions?.setReveal(revealed ? null : { key: item.key, side });
            feedback('selection');
          } else if (reveal) {
            suppress.current = true;
            actions?.setReveal(null);
          }
        }}
        onClick={event => {
          if (suppress.current && event.detail !== 0) {
            event.preventDefault();
            suppress.current = false;
          }
        }}
        to={
          item.kind === 'coloring-page'
            ? {
                pathname: item.href,
                search: createSearchParams({ returnTo: OVERVIEW_PATH }).toString(),
              }
            : item.href
        }
        className="group hover:bg-background/35 focus-visible:ring-ring/50 flex min-w-0 flex-1 touch-pan-y touch-pinch-zoom items-center gap-2.5 rounded-lg py-3 transition-colors select-none focus-visible:ring-[3px] focus-visible:outline-none @min-[32rem]/activity:gap-3.5"
        id={`overview-item-${item.key}`}
        state={isDiamondProject ? { from: 'overview' } : undefined}
      >
        <span
          className={cn(
            'bg-muted relative block size-[46px] shrink-0 overflow-hidden rounded-lg',
            revealed ? '@max-[24rem]/activity:hidden' : '@min-[32rem]/activity:size-18'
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
      <QuickLog
        item={item}
        hidden={revealed || !!order}
        mode={mode}
        open={() => openLog('log')}
        close={() => setMode(null)}
      />
      {actions && <HomeRowActions item={item} order={order} openLog={openLog} />}
    </li>
  );
}
