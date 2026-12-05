import { useState } from 'react';
import { Gem, Palette } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import MarkdownContent from '@/components/notes/MarkdownContent';
import ImageGallery from '@/components/projects/ImageGallery';
import { JournalEntryRow } from '@/components/shared/JournalEntryRow';
import { textLinkActionClass } from '@/components/ui/variants';
import type { NotesFeedItem as NotesFeedItemModel } from '@/hooks/queries/useNotesFeed';
import { cn } from '@/lib/utils';
import { formatNoteDate } from '@/utils/date/timezoneUtils';
import { extractVisibleNoteText } from '@/utils/progressNoteContent';

const LONG_NOTE_THRESHOLD = 280;

interface NotesFeedItemProps {
  item: NotesFeedItemModel;
  hideDate?: boolean;
  nextIsSameDay?: boolean;
  showCraftLabel?: boolean;
}

function SourceCover({ kind, coverUrl }: { kind: NotesFeedItemModel['kind']; coverUrl?: string }) {
  const isDiamond = kind === 'diamond';
  const Icon = isDiamond ? Gem : Palette;

  return (
    <span
      aria-hidden="true"
      className={cn(
        'bg-muted ring-border/60 relative inline-flex shrink-0 items-center justify-center overflow-hidden ring-1',
        isDiamond ? 'size-7 rounded-md' : 'h-7 w-[21px] rounded-[3px]'
      )}
    >
      {coverUrl ? (
        <PrivateFileImage
          src={coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : (
        <Icon className="text-muted-foreground size-3.5" />
      )}
    </span>
  );
}

export function NotesFeedItem({
  item,
  hideDate = false,
  nextIsSameDay = false,
  showCraftLabel = true,
}: NotesFeedItemProps) {
  const [expanded, setExpanded] = useState(false);

  const dateLabel = formatNoteDate(item.date, 'MMM d');
  const weekdayLabel = formatNoteDate(item.date, 'EEE');
  const fullDateLabel = formatNoteDate(item.date, 'EEE, MMM d');
  const visibleContent = extractVisibleNoteText(item.content);
  const hasContent = visibleContent.length > 0;
  const hasPhoto = Boolean(item.imageUrl);
  const isStub = !hasContent && !hasPhoto;
  const isLongNote = hasContent && !hasPhoto && visibleContent.length > LONG_NOTE_THRESHOLD;
  const isDiamond = item.kind === 'diamond';
  const craftText = isDiamond ? 'Diamond painting' : 'Coloring book';
  const pageText = !isDiamond && item.source.pageNumber ? `Page ${item.source.pageNumber}` : null;

  const nodeShape = isDiamond ? 'diamond' : 'circle';
  const spacing = isStub ? 'stub' : nextIsSameDay ? 'tight' : 'default';

  if (isStub) {
    return (
      <JournalEntryRow
        dateTime={item.date.slice(0, 10)}
        dateLabel={dateLabel}
        dateSublabel={weekdayLabel}
        hideDate={hideDate}
        nodeShape={nodeShape}
        nodeFilled={false}
        nodeTone="subtle"
        spacing={spacing}
      >
        <p className="text-muted-foreground text-sm leading-relaxed">
          Logged progress on{' '}
          <Link
            to={item.source.detailUrl}
            className="text-foreground hover:text-link focus-visible:ring-ring/50 inline-flex items-center rounded-sm font-semibold underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:outline-none pointer-coarse:min-h-11"
          >
            {item.source.title}
          </Link>
          {pageText ? <span> · {pageText}</span> : null}
          <span className="sr-only"> ({craftText})</span>
        </p>
      </JournalEntryRow>
    );
  }

  const metaParts = showCraftLabel ? [craftText, pageText].filter(Boolean).join(' · ') : pageText;

  const header = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <SourceCover kind={item.kind} coverUrl={item.source.coverUrl} />
      <Link
        to={item.source.detailUrl}
        className="text-foreground hover:text-link focus-visible:ring-ring/50 inline-flex items-center rounded-sm text-[15px] font-semibold underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:outline-none pointer-coarse:min-h-11"
      >
        {item.source.title}
      </Link>
      {metaParts ? <span className="text-muted-foreground text-xs">{metaParts}</span> : null}
      {!showCraftLabel ? <span className="sr-only">{craftText}</span> : null}
    </div>
  );

  const photoAlt = `Progress update from ${fullDateLabel || item.source.title}`;

  return (
    <JournalEntryRow
      dateTime={item.date.slice(0, 10)}
      dateLabel={dateLabel}
      dateSublabel={weekdayLabel}
      hideDate={hideDate}
      nodeShape={nodeShape}
      nodeFilled={hasPhoto}
      spacing={spacing}
      header={header}
    >
      {hasPhoto && hasContent ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
          <div className="w-full max-w-[340px] shrink-0 overflow-hidden rounded-xl sm:w-[220px] lg:w-[240px]">
            <ImageGallery
              imageUrl={item.imageUrl!}
              alt={photoAlt}
              previewFit="contain"
              size="full"
            />
          </div>
          <div className="text-foreground max-w-[60ch] min-w-0 text-[15px] leading-[1.6]">
            <MarkdownContent content={item.content} />
          </div>
        </div>
      ) : hasPhoto ? (
        <div className="w-full max-w-[360px] overflow-hidden rounded-xl">
          <ImageGallery imageUrl={item.imageUrl!} alt={photoAlt} previewFit="contain" size="full" />
        </div>
      ) : (
        <div className="max-w-[60ch]">
          <div
            className={cn(
              'text-foreground',
              isLongNote ? 'text-base leading-[1.65]' : 'text-[15px] leading-[1.6]',
              isLongNote && !expanded && 'line-clamp-6'
            )}
          >
            <MarkdownContent content={item.content} />
          </div>
          {isLongNote ? (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(prev => !prev)}
              className={cn(textLinkActionClass, 'mt-1')}
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          ) : null}
        </div>
      )}
    </JournalEntryRow>
  );
}
