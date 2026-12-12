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
import type { ProgressNote } from '@/types/project';
import { formatNoteDate } from '@/utils/date/timezoneUtils';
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
  const date = formatNoteDate(note.date, 'MMMM d, yyyy') || 'Undated';
  const hasPhoto = Boolean(note.imageUrl);
  const photo = note.imageUrl && (
    <ImageGallery
      imageUrl={note.imageUrl}
      alt={`Progress photo from ${date}`}
      instagramStyle={grid}
      naturalPreview={!grid}
      previewFit={grid ? 'cover' : 'contain'}
      size="full"
    />
  );

  if (grid) return <div className="min-w-0">{photo}</div>;

  const text = extractVisibleNoteText(note.content);
  const long = !hasPhoto && text.length > 280;
  return (
    <article className="min-w-0 space-y-1.5">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <time
          dateTime={note.date.slice(0, 10)}
          className="text-muted-foreground text-sm font-semibold"
        >
          {formatNoteDate(note.date, 'MMM d') || 'Undated'}
        </time>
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
      {photo}
      {text ? (
        <div>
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
    </article>
  );
}
