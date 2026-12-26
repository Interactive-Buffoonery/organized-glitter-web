import { useAutomaticReloadBlocker } from '@/utils/pwa/automaticReload';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Gem, Image as ImageIcon, Palette, Search } from 'lucide-react';

import { ProgressNoteDialog } from '@/components/projects/ProgressNoteDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { useCollectionNoteTargets } from '@/hooks/queries/useCollectionNoteTargets';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useBookNoteTargets } from '@/hooks/queries/useBookNoteTargets';
import { useNoteTargets } from '@/hooks/queries/useNoteTargets';
import useDebounce from '@/hooks/useDebounce';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAddNoteFlow, type AddNoteData } from '@/hooks/useAddNoteFlow';
import { cn } from '@/lib/utils';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import type { NoteTarget } from '@/services/pocketbase/overview.service';

export type PickerMode = { kind: 'targets' } | { kind: 'book'; bookId: string };

interface NoteTargetPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  mode?: PickerMode;
  verticals?: VerticalToggles;
  initialDate?: string;
  collectionIds?: string[] | null;
  validateScope?: () => Promise<boolean>;
  onSaved?: (date: string) => void;
}

const TARGETS_MODE: PickerMode = { kind: 'targets' };
const MIN_SEARCH_LENGTH = 2;
const SKELETON_KEYS = ['first', 'second', 'third', 'fourth'];

const MODE_COPY = {
  targets: {
    heading: 'In-progress pages and projects',
    searchLabel: 'Search kits and pages',
    searchPlaceholder: 'Search kits and pages',
  },
  book: {
    heading: 'Pages in this book',
    searchLabel: 'Search pages in this book',
    searchPlaceholder: 'Search pages',
  },
} as const;

const CRAFT_ICON = {
  'diamond-project': Gem,
  'coloring-page': Palette,
} as const;

function TargetRow({
  target,
  onSelect,
}: {
  target: NoteTarget;
  onSelect: (target: NoteTarget) => void;
}) {
  const CraftIcon = CRAFT_ICON[target.kind];

  return (
    <button
      type="button"
      onClick={() => onSelect(target)}
      className={cn(
        'group border-border/60 hover:bg-muted/40 focus-visible:ring-ring/50 grid w-full',
        'grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 border-b py-3 text-left',
        'transition-colors last:border-b-0 focus-visible:ring-[3px] focus-visible:outline-none'
      )}
    >
      <span className="bg-muted relative block aspect-square overflow-hidden rounded-lg">
        {target.thumbnailUrl ? (
          <PrivateFileImage
            src={target.thumbnailUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <span className="text-muted-foreground flex size-full items-center justify-center">
            <ImageIcon aria-hidden="true" className="size-4" />
          </span>
        )}
      </span>

      <span className="min-w-0">
        <span className="text-foreground group-hover:text-primary flex items-center gap-1.5 text-sm font-semibold transition-colors">
          <CraftIcon aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
          <span
            className={target.kind === 'coloring-page' ? 'line-clamp-2 wrap-anywhere' : 'truncate'}
          >
            {target.title}
          </span>
        </span>
        {target.subtitle ? (
          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
            {target.subtitle}
          </span>
        ) : null}
      </span>

      <ChevronRight
        aria-hidden="true"
        className="text-muted-foreground group-hover:text-primary size-4 transition-colors"
      />
    </button>
  );
}

function TargetList({
  targets,
  isLoading,
  error,
  emptyMessage,
  onSelect,
}: {
  targets: NoteTarget[];
  isLoading: boolean;
  error: boolean;
  emptyMessage: string;
  onSelect: (target: NoteTarget) => void;
}) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {SKELETON_KEYS.map(key => (
          <div key={key} className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-destructive-text py-8 text-center text-sm">
        Could not load your kits and pages. Please try again.
      </p>
    );
  }

  if (targets.length === 0) {
    return <p className="text-muted-foreground py-8 text-center text-sm">{emptyMessage}</p>;
  }

  return (
    <div>
      {targets.map(target => (
        <TargetRow key={`${target.kind}:${target.id}`} target={target} onSelect={onSelect} />
      ))}
    </div>
  );
}

function filterBookTargets(targets: NoteTarget[], searchTerm: string): NoteTarget[] {
  const normalized = searchTerm.trim().toLocaleLowerCase();
  if (normalized.length < MIN_SEARCH_LENGTH) return targets;

  return targets.filter(target =>
    [target.title, target.subtitle].some(value => value.toLocaleLowerCase().includes(normalized))
  );
}

export function NoteTargetPicker({
  open,
  onOpenChange,
  onCloseAutoFocus,
  mode = TARGETS_MODE,
  verticals,
  initialDate,
  collectionIds = null,
  validateScope,
  onSaved,
}: NoteTargetPickerProps) {
  useAutomaticReloadBlocker(open);
  const isMobile = useIsMobile();
  const [selectedTarget, setSelectedTarget] = useState<NoteTarget | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const { submitNote, isSubmitting } = useAddNoteFlow();

  const isBookMode = mode.kind === 'book';
  const scoped = collectionIds !== null;
  const trimmedSearchTerm = searchTerm.trim();
  const activeSearchTerm = trimmedSearchTerm.length >= MIN_SEARCH_LENGTH ? trimmedSearchTerm : '';
  const librarySearch = open && (!isBookMode || scoped) ? activeSearchTerm : '';
  const debouncedSearch = useDebounce(librarySearch, 220);
  const waitingForSearch = librarySearch !== '' && librarySearch !== debouncedSearch;
  const noteTargetsQuery = useNoteTargets({
    enabled: open && !scoped && !isBookMode && !waitingForSearch,
    searchTerm: waitingForSearch ? '' : librarySearch,
    verticals,
  });
  const bookQuery = useBookNoteTargets(isBookMode ? mode.bookId : undefined, {
    enabled: open && !scoped && isBookMode,
  });
  const scopedQuery = useCollectionNoteTargets({
    enabled: open && scoped && !waitingForSearch,
    collectionIds,
    bookId: isBookMode ? mode.bookId : undefined,
    searchTerm: debouncedSearch,
    verticals,
  });
  const activeQuery = isBookMode ? bookQuery : noteTargetsQuery;
  const visibleTargets = useMemo(
    () =>
      scoped
        ? [
            ...new Map(
              scopedQuery.data?.pages.flatMap(page =>
                page.items.map(target => [`${target.kind}:${target.id}`, target] as const)
              )
            ).values(),
          ]
        : isBookMode
          ? filterBookTargets(activeQuery.data ?? [], trimmedSearchTerm)
          : (activeQuery.data ?? []),
    [activeQuery.data, isBookMode, scoped, scopedQuery.data, trimmedSearchTerm]
  );
  const automaticTarget =
    open &&
    scoped &&
    !searchTerm &&
    !debouncedSearch &&
    !scopedQuery.isError &&
    !scopedQuery.isFetching &&
    !scopedQuery.hasNextPage &&
    visibleTargets.length === 1
      ? visibleTargets[0]
      : null;
  if (!selectedTarget && automaticTarget) setSelectedTarget(automaticTarget);
  const target = selectedTarget ?? automaticTarget;

  const copy =
    scoped && !isBookMode
      ? { ...MODE_COPY.targets, heading: 'Kits and pages in these collections' }
      : MODE_COPY[mode.kind];
  const isSearching = trimmedSearchTerm.length >= MIN_SEARCH_LENGTH;
  const emptyMessage = isSearching
    ? isBookMode
      ? 'No pages in this book match your search.'
      : 'No kits or pages match your search.'
    : scoped
      ? 'No eligible kits or pages in these collections.'
      : isBookMode
        ? 'This book has no pages yet. Add a page first.'
        : 'Nothing is in progress right now. Search for another kit or coloring page, or create one first.';

  const closeAll = () => {
    setSelectedTarget(null);
    setSearchTerm('');
    onOpenChange(false);
  };

  const handleSubmit = async (noteData: AddNoteData) => {
    if (!target) return false;
    const saved = await submitNote(
      target,
      noteData,
      collectionIds ? { collectionIds, verticals, validateScope } : undefined
    );
    if (!saved) return false;
    closeAll();
    onSaved?.(noteData.date);
    return true;
  };

  const listOpen = open && target === null;
  const onListCloseAutoFocus = target ? undefined : onCloseAutoFocus;
  const query = scoped ? scopedQuery : activeQuery;
  const list = (
    <>
      <TargetList
        targets={visibleTargets}
        isLoading={waitingForSearch || query.isLoading}
        error={!!query.error}
        emptyMessage={emptyMessage}
        onSelect={setSelectedTarget}
      />
      {query.isError && (
        <Button type="button" variant="link" onClick={() => void query.refetch()}>
          Retry
        </Button>
      )}
      {scoped && !waitingForSearch && !query.isError && scopedQuery.hasNextPage && (
        <Button
          type="button"
          variant="link"
          disabled={scopedQuery.isFetchingNextPage}
          onClick={async () => {
            if (await validateScope?.()) await scopedQuery.fetchNextPage();
          }}
        >
          Show more
        </Button>
      )}
      {scoped && !searchTerm && query.isSuccess && !visibleTargets.length && (
        <Link
          className="text-link block min-h-11 text-center underline"
          to={collectionIds?.length === 1 ? `/collections/${collectionIds[0]}` : '/collections'}
        >
          Add items to a collection
        </Link>
      )}
    </>
  );

  return (
    <>
      {isMobile ? (
        <Drawer open={listOpen} onOpenChange={value => !value && closeAll()}>
          <DrawerContent
            className="h-[70dvh]"
            // Drawers leave focus behind the overlay. Focus the drawer, not the search field, so the
            // phone keyboard stays closed.
            onOpenAutoFocus={event => (event.currentTarget as HTMLElement).focus()}
            onCloseAutoFocus={onListCloseAutoFocus}
          >
            <DrawerTitle className="sr-only">{copy.heading}</DrawerTitle>
            <div className="flex h-full flex-col">
              <header className="space-y-3 px-4 pt-2 pb-3">
                <h2 className="text-lg font-semibold">{copy.heading}</h2>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  />
                  <Input
                    type="search"
                    value={searchTerm}
                    onChange={event => setSearchTerm(event.target.value)}
                    aria-label={copy.searchLabel}
                    placeholder={copy.searchPlaceholder}
                    className="pl-9"
                  />
                </div>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {list}
              </div>
            </div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={listOpen} onOpenChange={value => !value && closeAll()}>
          <DialogContent
            className="flex max-h-[70dvh] flex-col overflow-hidden"
            onCloseAutoFocus={onListCloseAutoFocus}
          >
            <DialogHeader>
              <DialogTitle>{copy.heading}</DialogTitle>
            </DialogHeader>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                aria-label={copy.searchLabel}
                placeholder={copy.searchPlaceholder}
                className="pl-9"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{list}</div>
          </DialogContent>
        </Dialog>
      )}

      <ProgressNoteDialog
        open={open && target !== null}
        onOpenChange={value => !value && closeAll()}
        onCloseAutoFocus={onCloseAutoFocus}
        onSubmit={handleSubmit}
        disabled={isSubmitting}
        target={target ?? undefined}
        initialDate={initialDate}
      />
    </>
  );
}
