import { useState } from 'react';
import { Grid3x3, Highlighter, History } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import MarkdownContent from '@/components/notes/MarkdownContent';
import ImageGallery from '@/components/projects/ImageGallery';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { textLinkActionClass } from '@/components/ui/variants';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import { cn } from '@/lib/utils';
import { photoPreviewUrl, photoThumbnailUrl } from '@/services/pocketbase/coloringThumbnails';
import { formatNoteDate } from '@/utils/date/timezoneUtils';
import { extractVisibleNoteText } from '@/utils/progressNoteContent';

function useJournalReturn(item: Note) {
  const { pathname, search } = useLocation();
  return item.membershipKey && pathname === '/notes'
    ? { from: 'notes', returnTo: pathname + search, collectionHistory: true }
    : undefined;
}

export function SourceCover({ item, large = false }: { item: Note; large?: boolean }) {
  const Icon = item.kind === 'diamond' ? Grid3x3 : Highlighter;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'bg-muted ring-border/60 inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-1',
        large ? 'size-[60px] sm:size-[72px]' : 'size-10'
      )}
    >
      {item.source.coverUrl ? (
        <PrivateFileImage
          src={item.source.coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : (
        <Icon className="text-muted-foreground size-5" />
      )}
    </span>
  );
}

export function NotesFeedItem({
  item,
  scoped = false,
  onHistory,
  sameDay = false,
}: {
  item: Note;
  scoped?: boolean;
  onHistory?: (note: Note) => void;
  sameDay?: boolean;
}) {
  const journalReturn = useJournalReturn(item);
  const [expanded, setExpanded] = useState(false);
  const { source, imageUrl } = item;
  const text = extractVisibleNoteText(item.content);
  const long = !imageUrl && text.length > 280;
  const dateLabel = formatNoteDate(
    item.date,
    !onHistory ? 'MMMM d, yyyy' : sameDay ? 'EEE, MMM d' : 'MMM d'
  );
  const diamond = item.kind === 'diamond';
  const photo = imageUrl && (
    <ImageGallery
      imageUrl={imageUrl}
      previewUrl={photoPreviewUrl(imageUrl)}
      alt={source.title + ', ' + formatNoteDate(item.date, 'MMMM d, yyyy')}
      naturalPreview
      previewFit="cover"
      size="full"
    />
  );
  return (
    <article
      data-node-shape={diamond ? 'diamond' : 'circle'}
      data-node-filled={Boolean(imageUrl)}
      className="border-border/70 space-y-3 border-b py-4 last:border-0"
    >
      <div className="flex items-center gap-2.5">
        {!scoped && <SourceCover item={item} />}
        <div className="min-w-0 flex-1">
          <Link
            to={source.detailUrl}
            state={journalReturn}
            className="hover:text-link line-clamp-2 w-fit max-w-full text-base leading-tight font-bold wrap-anywhere hover:underline sm:text-lg"
          >
            {source.title}
          </Link>
          <div className="text-muted-foreground mt-0.5 text-[13px] sm:text-sm">
            <time dateTime={item.date.slice(0, 10)} className="mr-3">
              {dateLabel}
            </time>{' '}
            <span className="sr-only">{diamond ? 'Diamond painting' : 'Coloring book'}</span>
            <span aria-hidden>{diamond ? 'Diamond painting' : 'Coloring'}</span>
            {item.membershipKey && source.status === 'archived' && <span>, Archived</span>}
            {item.membershipKey && source.status === 'destashed' && <span>, Destashed</span>}
            {!diamond && source.pageNumber ? (
              <>
                , <span>Page {source.pageNumber}</span>
              </>
            ) : null}
          </div>
        </div>
        {onHistory && (
          <button
            type="button"
            onClick={() => onHistory(item)}
            className="text-muted-foreground hover:text-link flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium"
          >
            <History className="size-4" />
            History
          </button>
        )}
      </div>
      {photo}
      {text ? (
        <div className={cn('wrap-anywhere', imageUrl ? 'text-base' : 'text-lg leading-relaxed')}>
          <div className={cn(long && !expanded && 'line-clamp-6')}>
            <MarkdownContent content={item.content} />
          </div>
          {long && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className={textLinkActionClass}
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}
        </div>
      ) : !photo ? (
        <p className="text-muted-foreground text-sm">Logged progress on {source.title}</p>
      ) : null}
    </article>
  );
}

export function NoteGridPhoto({ item }: { item: Note }) {
  const journalReturn = useJournalReturn(item);
  const [zoomed, setZoomed] = useState(false);
  const { imageUrl, source } = item;
  if (!imageUrl) return null;
  const date = formatNoteDate(item.date, 'MMMM d, yyyy');
  const label = source.title + ', ' + date;
  return (
    <Dialog
      onOpenChange={open => {
        if (!open) setZoomed(false);
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={'Open note for ' + label}
          className="bg-muted block aspect-square w-full overflow-hidden"
        >
          <PrivateFileImage
            src={photoThumbnailUrl(imageUrl)}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        onEscapeKeyDown={event => {
          // The gallery can be visible before it takes over Escape from the note.
          if (!zoomed) return;
          event.preventDefault();
          setZoomed(false);
        }}
        className="max-h-[90dvh] w-[calc(100%-1.5rem)] grid-rows-[auto_minmax(0,1fr)] gap-3 rounded-xl p-4 sm:p-5"
      >
        <div className="max-h-[25dvh] min-w-0 overflow-y-auto pr-12">
          <DialogTitle className="wrap-anywhere">
            <Link
              to={source.detailUrl}
              state={journalReturn}
              className="hover:text-link hover:underline"
            >
              {source.title}
            </Link>
          </DialogTitle>
          <div className="text-muted-foreground mt-1 text-sm">
            <time dateTime={item.date.slice(0, 10)}>{date}</time>{' '}
            {item.kind === 'coloring' && source.pageNumber ? (
              <span className="ml-3">Page {source.pageNumber}</span>
            ) : null}
          </div>
        </div>
        <div className="min-w-0 space-y-3 overflow-y-auto overscroll-contain">
          <ImageGallery
            dialog={{ open: zoomed, onOpenChange: setZoomed }}
            imageUrl={imageUrl}
            previewUrl={photoPreviewUrl(imageUrl)}
            alt={label}
            previewFit="contain"
            size="full"
          />
          <MarkdownContent content={item.content} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
