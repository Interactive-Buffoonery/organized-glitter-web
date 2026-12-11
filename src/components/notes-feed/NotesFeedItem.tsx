import { useState } from 'react';
import { Gem, History, Palette } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import MarkdownContent from '@/components/notes/MarkdownContent';
import ImageGallery from '@/components/projects/ImageGallery';
import { textLinkActionClass } from '@/components/ui/variants';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import { cn } from '@/lib/utils';
import { formatNoteDate } from '@/utils/date/timezoneUtils';
import { extractVisibleNoteText } from '@/utils/progressNoteContent';

export function SourceCover({ item, large = false }: { item: Note; large?: boolean }) {
  const Icon = item.kind === 'diamond' ? Gem : Palette;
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
  grid = false,
}: {
  item: Note;
  scoped?: boolean;
  onHistory?: (note: Note) => void;
  sameDay?: boolean;
  grid?: boolean;
}) {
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
      alt={source.title + ' · ' + formatNoteDate(item.date, 'MMMM d, yyyy')}
      naturalPreview={!grid}
      instagramStyle={grid}
      previewFit="cover"
      size="full"
    />
  );
  if (grid) return <div className="min-w-0">{photo}</div>;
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
            className="hover:text-link line-clamp-2 w-fit max-w-full text-base leading-tight font-bold wrap-anywhere hover:underline sm:text-lg"
          >
            {source.title}
          </Link>
          <div className="text-muted-foreground mt-0.5 text-[13px] sm:text-sm">
            <time dateTime={item.date.slice(0, 10)}>{dateLabel}</time>{' '}
            <span className="sr-only">{diamond ? 'Diamond painting' : 'Coloring book'}</span>
            <span aria-hidden> · {diamond ? 'Diamond painting' : 'Coloring'}</span>
            {!diamond && source.pageNumber ? (
              <>
                {' '}
                · <span>Page {source.pageNumber}</span>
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
