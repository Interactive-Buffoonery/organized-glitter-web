import { useId, useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, Grid2X2, List } from 'lucide-react';

import { groupItemsByMonth } from '@/components/notes-feed/groupItemsByMonth';
import { Button } from '@/components/ui/button';
import { useConfirmationDialog } from '@/hooks/useConfirmationDialog';
import { useMobileDevice } from '@/hooks/use-mobile';
import type { ProgressNote, ProgressNoteChanges } from '@/types/project';
import { cn } from '@/lib/utils';

import { ProgressNoteEditDrawer } from '../ProgressNoteEditDrawer';
import { DetailProgressEntry, type ChooseProgressPhoto } from './DetailProgressEntry';

interface DetailProgressFeedProps {
  progressNotes: ProgressNote[];
  craft?: 'kit' | 'coloring';
  onUpdateProgressNote?: (noteId: string, changes: ProgressNoteChanges) => Promise<void>;
  onDeleteProgressNote?: (noteId: string) => Promise<void>;
  onDeleteProgressNoteImage?: (noteId: string) => Promise<void>;
  choosePhoto?: ChooseProgressPhoto;
  disabled?: boolean;
}

export function DetailProgressFeed({
  progressNotes,
  craft = 'kit',
  onUpdateProgressNote,
  onDeleteProgressNote,
  onDeleteProgressNoteImage,
  choosePhoto,
  disabled,
}: DetailProgressFeedProps) {
  const prefix = useId();
  const { isPhone } = useMobileDevice();
  const [grid, setGrid] = useState(false);
  const [editing, setEditing] = useState<{
    note: ProgressNote;
    isPhone: boolean;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const { confirmAction, ConfirmationDialog } = useConfirmationDialog();

  const hasPhotos = progressNotes.some(note => !!note.imageUrl);
  const showingGrid = grid && hasPhotos;
  const groups = useMemo(
    () =>
      groupItemsByMonth(showingGrid ? progressNotes.filter(note => note.imageUrl) : progressNotes),
    [progressNotes, showingGrid]
  );
  const monthId = (key: string) => `${prefix}-${key || 'undated'}`;

  return (
    <div className="mt-5 min-w-0">
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex items-center">
          <CalendarDays aria-hidden="true" className="pointer-events-none absolute left-2 size-4" />
          <select
            aria-label="Jump to month"
            className="focus-visible:ring-ring min-h-11 cursor-pointer appearance-none rounded-md bg-transparent py-2 pr-8 pl-8 text-sm font-medium focus-visible:ring-2"
            value=""
            onChange={event => {
              if (!event.target.value) return;
              const group = document.getElementById(event.target.value);
              group?.scrollIntoView({ block: 'start' });
              group?.focus({ preventScroll: true });
            }}
          >
            <option value="">Jump to month</option>
            {groups.map(({ key, label }) => (
              <option key={key} value={monthId(key)}>
                {label || 'Undated'}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 size-4" />
        </div>
        {hasPhotos && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 px-2"
            onClick={() => setGrid(!showingGrid)}
          >
            {showingGrid ? <List /> : <Grid2X2 />}
            {showingGrid ? 'Feed' : 'Grid'}
          </Button>
        )}
      </div>

      <div className={cn('mt-1', showingGrid ? 'space-y-6' : 'space-y-3')}>
        {groups.map(({ key, label, items }) => (
          <section
            key={key}
            id={monthId(key)}
            aria-label={label || 'Undated'}
            tabIndex={-1}
            className="scroll-mt-[calc(var(--site-header-total-height,76px)+5.5rem)]"
          >
            <h3
              className={cn(
                'text-muted-foreground text-sm font-semibold',
                showingGrid
                  ? 'mb-2'
                  : 'after:bg-border flex items-center gap-3 pt-2 pb-1 after:h-px after:flex-1'
              )}
            >
              {label || 'Undated'}
            </h3>
            <div className={showingGrid ? 'grid grid-cols-3 gap-2 sm:grid-cols-4' : undefined}>
              {items.map(note => (
                <DetailProgressEntry
                  key={note.id}
                  note={note}
                  grid={showingGrid}
                  disabled={disabled}
                  choosePhoto={choosePhoto}
                  onEdit={
                    onUpdateProgressNote
                      ? trigger => setEditing({ note, isPhone, trigger })
                      : undefined
                  }
                  onDelete={
                    onDeleteProgressNote
                      ? async () => {
                          if (
                            await confirmAction(
                              'Delete progress note?',
                              'This permanently deletes the entry and any photo attached to it.',
                              true
                            )
                          ) {
                            await onDeleteProgressNote(note.id);
                          }
                        }
                      : undefined
                  }
                  onRemovePhoto={
                    onDeleteProgressNoteImage
                      ? async () => {
                          if (
                            await confirmAction(
                              'Remove progress photo?',
                              'The photo will be deleted and the progress note will stay in your feed.',
                              true
                            )
                          ) {
                            await onDeleteProgressNoteImage(note.id);
                          }
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <ConfirmationDialog />
      {editing && onUpdateProgressNote && (
        <ProgressNoteEditDrawer
          key={editing.note.id}
          note={editing.note}
          craft={craft}
          isPhone={editing.isPhone}
          onSave={onUpdateProgressNote}
          onClose={() => setEditing(null)}
          returnFocus={editing.trigger}
        />
      )}
    </div>
  );
}
