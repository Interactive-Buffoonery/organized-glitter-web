import { useRef, useState } from 'react';
import { Ellipsis, ImageMinus, ImagePlus, Pencil, Trash2 } from 'lucide-react';

import MarkdownContent from '@/components/notes/MarkdownContent';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { textLinkActionClass } from '@/components/ui/variants';
import { cn } from '@/lib/utils';
import { photoPreviewUrl, photoThumbnailUrl } from '@/services/pocketbase/coloringThumbnails';
import type { ProgressNote } from '@/types/project';
import { formatLocalDate, parseNoteDate } from '@/utils/date/timezoneUtils';
import { extractVisibleNoteText } from '@/utils/progressNoteContent';

import ImageGallery from '../ImageGallery';

export interface ChooseProgressPhoto {
  label: 'Set as cover' | 'Set as main photo';
  onChoose: (noteId: string) => void;
}

interface DetailProgressEntryProps {
  note: ProgressNote;
  grid: boolean;
  disabled?: boolean;
  choosePhoto?: ChooseProgressPhoto;
  onEdit?: (trigger: HTMLButtonElement | null) => void;
  onDelete?: () => Promise<void>;
  onRemovePhoto?: () => Promise<void>;
}

export function DetailProgressEntry({
  note,
  grid,
  disabled,
  choosePhoto,
  onEdit,
  onDelete,
  onRemovePhoto,
}: DetailProgressEntryProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const parsedDate = parseNoteDate(note.date);
  const date = parsedDate ? formatLocalDate(parsedDate, 'MMMM d, yyyy') : 'Undated';
  const text = grid ? '' : extractVisibleNoteText(note.content);
  const hasPhoto = Boolean(note.imageUrl);
  const photo = note.imageUrl && (
    <ImageGallery
      imageUrl={note.imageUrl}
      previewUrl={(grid ? photoThumbnailUrl : photoPreviewUrl)(note.imageUrl)}
      alt={`Progress photo from ${date}`}
      instagramStyle={grid}
      naturalPreview={!grid}
      previewClassName={text ? 'rounded-b-none bg-card' : undefined}
      previewFit={grid ? 'cover' : 'contain'}
      size="full"
    />
  );

  if (grid) return <div className="min-w-0">{photo}</div>;

  const long = !hasPhoto && text.length > 280;
  return (
    <article className="border-border/60 grid min-w-0 grid-cols-[1fr_auto] items-start gap-x-4 gap-y-2 border-b py-5 last:border-0 sm:grid-cols-[4rem_minmax(0,1fr)_auto]">
      {parsedDate ? (
        <time
          dateTime={formatLocalDate(parsedDate, 'yyyy-MM-dd')}
          className="top-[calc(var(--site-header-total-height,76px)+5.5rem)] flex items-baseline gap-2 max-sm:self-center sm:sticky sm:flex-col sm:gap-1"
        >
          <span className="sr-only">{date}</span>
          <span
            aria-hidden="true"
            className="text-2xl leading-none font-bold tabular-nums sm:text-3xl"
          >
            {parsedDate.getDate()}
          </span>
          <span aria-hidden="true" className="text-muted-foreground text-sm font-semibold">
            {formatLocalDate(parsedDate, 'EEE')}
          </span>
        </time>
      ) : (
        <span className="text-muted-foreground text-sm font-semibold max-sm:self-center">
          Undated
        </span>
      )}
      <div className="col-start-2 row-start-1 sm:col-start-3">
        {(onEdit || onDelete || (hasPhoto && (choosePhoto || onRemovePhoto))) && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button asChild variant="ghost" size="icon" className="text-muted-foreground">
                <button
                  ref={trigger}
                  type="button"
                  aria-label={`Entry actions for ${date}`}
                  disabled={disabled}
                >
                  <Ellipsis aria-hidden="true" />
                </button>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="[&_[role=menuitem]]:gap-2 [&_[role=menuitem]]:pointer-coarse:min-h-11"
            >
              {hasPhoto && choosePhoto && (
                <DropdownMenuItem onSelect={() => choosePhoto.onChoose(note.id)}>
                  <ImagePlus aria-hidden="true" className="size-4" /> {choosePhoto.label}
                </DropdownMenuItem>
              )}
              {onEdit && (
                <DropdownMenuItem onSelect={() => onEdit(trigger.current)}>
                  <Pencil aria-hidden="true" className="size-4" /> Edit progress note
                </DropdownMenuItem>
              )}
              {hasPhoto && onRemovePhoto && (
                <DropdownMenuItem onSelect={() => void onRemovePhoto()}>
                  <ImageMinus aria-hidden="true" className="size-4" /> Remove photo
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem
                  className="text-destructive-text"
                  onSelect={() => void onDelete()}
                >
                  <Trash2 aria-hidden="true" className="size-4" /> Delete note
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="col-span-full row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        {photo}
        {text ? (
          <div className={hasPhoto ? 'bg-card rounded-b-lg p-3' : undefined}>
            <MarkdownContent
              content={note.content}
              className={cn(!hasPhoto && 'text-lg', long && !expanded && 'line-clamp-6')}
            />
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
          <p className="text-muted-foreground text-sm">Logged progress</p>
        ) : null}
      </div>
    </article>
  );
}
