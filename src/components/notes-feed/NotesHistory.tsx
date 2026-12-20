import type { NotesFeedItem as Note, NotesFeedFilters } from '@/hooks/queries/useNotesFeed';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { textLinkActionClass } from '@/components/ui/variants';
import { NotesFeedItem } from './NotesFeedItem';
import { noteScope } from './noteArchive';
import { useNoteArchive } from './useNoteArchive';

export function ArchivePrompt({ feed }: { feed: ReturnType<typeof useNoteArchive> }) {
  if (!feed.loadArchive) return null;
  const loaded = feed.items.length;
  const total = feed.data?.pages[0]?.totalItems;
  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-2 text-sm">
      <span>
        {total && total > 0 ? `${loaded} of ${total} notes loaded` : `${loaded} notes loaded`}
      </span>
      <button type="button" className={textLinkActionClass} onClick={feed.loadArchive}>
        Load all notes
      </button>
    </div>
  );
}

export function NotesHistory({
  history,
  onClose,
  scope,
  validateScope,
}: {
  history: Note | null;
  onClose: () => void;
  scope?: NotesFeedFilters;
  validateScope?: () => Promise<boolean>;
}) {
  return (
    <Dialog
      open={!!history}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      {history && (
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)]"
        >
          <DialogTitle className="pr-5 wrap-anywhere">{history.source.title}</DialogTitle>
          <div className="overflow-y-auto">
            <ProjectHistory note={history} scope={scope} validateScope={validateScope} />
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

function ProjectHistory({
  note,
  scope,
  validateScope,
}: {
  note: Note;
  scope?: NotesFeedFilters;
  validateScope?: () => Promise<boolean>;
}) {
  const query = useNoteArchive(
    { ...scope, ...noteScope(note) },
    validateScope ? { validateScope } : undefined
  );
  return (
    <>
      <ArchivePrompt feed={query} />
      {query.items.map(entry => (
        <NotesFeedItem key={entry.id} item={entry} scoped />
      ))}
      {(query.isLoading || query.archive?.isLoading) && <Skeleton className="h-40" />}
      {(query.isError || query.archive?.isError) && (
        <button
          type="button"
          className={textLinkActionClass}
          onClick={() => (query.archive?.isError ? query.archive.refetch() : query.refetch())}
        >
          Retry loading history
        </button>
      )}
    </>
  );
}
