import './homeSwipe.css';
import { cn } from '@/lib/utils';
import { QuickLog } from '@/preview/QuickLog';
import { useContext, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { renderHomeRowActions, type LogMode } from './HomeRowActions';
import { HomeActions } from '@/features/overview/useHomeActions';
import { useHomeSwipe } from '@/features/overview/useHomeSwipe';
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

  const [keepManageMenu, setKeepManageMenu] = useState(false);
  const [inlineOpen, setInlineOpen] = useState(false);
  const inlineMore = useRef<HTMLButtonElement>(null);
  const actions = useContext(HomeActions);
  const reveal = actions?.reveal;
  const revealed = reveal?.key === item.key;
  const [mode, setMode] = useState<LogMode | null>(null);
  const side = revealed ? reveal.side : null;
  const swipe = useHomeSwipe(
    !!actions && !order,
    side,
    !!reveal,
    next => actions?.setReveal(next ? { key: item.key, side: next } : null),
    () => setInlineOpen(true)
  );
  const project = useRef<HTMLAnchorElement>(null);
  const setReveal = actions?.setReveal;
  const panel = side === 'manage' ? swipe.manage : swipe.log;
  useEffect(() => {
    if (!side || !setReveal) return;
    const dismiss = () => {
      if (panel.current?.contains(document.activeElement)) {
        project.current?.focus({ preventScroll: true });
      }
      setReveal(null);
    };
    window.addEventListener('scroll', dismiss, { passive: true });
    return () => {
      window.removeEventListener('scroll', dismiss);
      // A filter or Show less can remove this row while its panel is open.
      setReveal(current => (current === reveal ? null : current));
    };
  }, [panel, reveal, setReveal, side]);

  const openLog = (next: LogMode) => {
    actions?.setReveal(null);
    setMode(next);
  };
  const controls =
    actions &&
    renderHomeRowActions({
      actions,
      item,
      order,
      openLog,
      inlineMore,
      inlineOpen,
      setInlineOpen,
      keepManageMenu,
      setKeepManageMenu,
      managing: side === 'manage',
    });
  return (
    <li
      ref={rowRef}
      className={cn(
        'border-border/60 @container/activity overflow-clip border-b last:border-b-0',
        dragging && 'bg-card rounded-xl shadow-lg'
      )}
      onKeyDown={event => {
        if (event.key === 'Escape') actions?.setReveal(null);
      }}
    >
      <div
        ref={swipe.track}
        className={cn(
          'home-swipe-track relative flex items-center gap-1',
          typeof CSSPropertyRule === 'undefined' && 'home-swipe-fallback',
          !!grip && 'home-swipe-sortable',
          side === 'manage' && 'home-swipe-manage',
          side === 'log' && 'home-swipe-log'
        )}
      >
        {controls && !order && (
          <>
            <div
              ref={swipe.manage}
              aria-hidden={side !== 'manage'}
              inert={side !== 'manage'}
              className="home-swipe-leading absolute right-full pr-1"
            >
              {controls.manage}
            </div>
            <div
              ref={swipe.log}
              aria-hidden={side !== 'log'}
              inert={side !== 'log'}
              className="home-swipe-trailing absolute left-full pl-1"
            >
              {controls.log}
            </div>
          </>
        )}
        {grip && (
          <div aria-hidden={revealed} inert={revealed} className="home-swipe-grip">
            {grip}
          </div>
        )}
        <Link
          ref={project}
          style={actions && !order ? { WebkitTouchCallout: 'none' } : undefined}
          draggable={false}
          {...swipe.handlers}
          to={
            item.kind === 'coloring-page'
              ? {
                  pathname: item.href,
                  search: createSearchParams({ returnTo: OVERVIEW_PATH }).toString(),
                }
              : item.href
          }
          className="home-swipe-project group hover:bg-background/35 focus-visible:ring-ring/50 flex min-w-0 flex-1 touch-pan-y touch-pinch-zoom items-center gap-2.5 rounded-lg py-3 transition-colors select-none focus-visible:ring-[3px] focus-visible:outline-none focus-visible:ring-inset @min-[32rem]/activity:gap-3.5"
          id={`overview-item-${item.key}`}
          state={isDiamondProject ? { from: 'overview' } : undefined}
        >
          <span className="home-swipe-thumbnail bg-muted relative block size-[46px] shrink-0 overflow-hidden rounded-lg @min-[32rem]/activity:size-18">
            {!thumbnailReady && (
              <span className="text-muted-foreground flex size-full items-center justify-center">
                <ImageIcon aria-hidden="true" className="size-5" />
              </span>
            )}
            {item.thumbnailUrl && (
              <PrivateFileImage
                draggable={false}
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
        <div
          aria-hidden={revealed}
          inert={revealed}
          className="home-swipe-controls flex shrink-0 items-center gap-1"
        >
          {controls?.inline}
        </div>
        {mode && (
          <QuickLog
            item={item}
            openPhoto={mode === 'photo'}
            close={() => setMode(null)}
            restore={() => inlineMore.current?.focus({ preventScroll: true })}
          />
        )}
      </div>
    </li>
  );
}
