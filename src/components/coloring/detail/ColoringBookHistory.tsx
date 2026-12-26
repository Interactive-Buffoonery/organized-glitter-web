import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Grid2X2, History, List, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import MarkdownContent from '@/components/notes/MarkdownContent';
import ImageGallery from '@/components/projects/ImageGallery';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { buttonVariants, textLinkActionClass } from '@/components/ui/variants';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useMobileDevice } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { getColoringPageDetailPath } from '@/pages/coloringBookNavigation';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import {
  ColoringPageProgressNotesService,
  type ColoringPageProgressNoteDTO,
} from '@/services/pocketbase/coloringPageProgressNotes.service';
import { photoPreviewUrl, photoThumbnailUrl } from '@/services/pocketbase/coloringThumbnails';
import { formatNoteDate } from '@/utils/date/timezoneUtils';

interface BookHistoryProps {
  bookId: string;
  accountId: string;
  isMystery: boolean;
  pages: ColoringPageDTO[];
  returnTo: string;
}

export function ColoringBookHistory({
  bookId,
  accountId,
  isMystery,
  pages,
  returnTo,
}: BookHistoryProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { isPhone } = useMobileDevice();
  const query = useQuery({
    queryKey: [...queryKeys.coloring.pages.bookPhotos(bookId, accountId), 'history'],
    queryFn: () =>
      ColoringPageProgressNotesService.listAllForUser({
        userId: accountId,
        sourceId: bookId,
        feedOnly: true,
      }),
    enabled: open,
  });
  const changeOpen = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) trigger.current?.focus();
  };
  const body = query.isError ? (
    <div className="space-y-2 p-4" role="alert">
      <p>Could not load page history.</p>
      <Button
        type="button"
        variant="outline"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        Retry
      </Button>
    </div>
  ) : query.isPending ? (
    <p className="p-4" role="status">
      Loading page history
    </p>
  ) : (
    <ColoringBookHistoryEntries
      bookId={bookId}
      isMystery={isMystery}
      pages={pages}
      returnTo={returnTo}
      notes={query.data}
    />
  );

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'min-h-11 px-2')}
        onClick={() => setOpen(true)}
      >
        <History aria-hidden="true" /> History
      </button>
      {isPhone ? (
        <Drawer open={open} onOpenChange={changeOpen} shouldScaleBackground={false}>
          <DrawerContent
            className="h-[min(87dvh,48rem)] gap-0"
            onCloseAutoFocus={event => {
              event.preventDefault();
              trigger.current?.focus();
            }}
          >
            <div className="flex items-center justify-between gap-2 px-4 pb-1">
              <DrawerTitle>Page history</DrawerTitle>
              <DrawerDescription className="sr-only">
                Progress entries for this book’s pages.
              </DrawerDescription>
              <Button
                type="button"
                variant="ghost"
                size="icon-touch"
                aria-label="Close"
                onClick={() => changeOpen(false)}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            {body}
          </DrawerContent>
        </Drawer>
      ) : (
        <Sheet open={open} onOpenChange={changeOpen}>
          <SheetContent
            side="right"
            className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
            onCloseAutoFocus={event => {
              event.preventDefault();
              trigger.current?.focus();
            }}
          >
            <SheetTitle className="px-5 pt-5 pb-3">Page history</SheetTitle>
            <SheetDescription className="sr-only">
              Progress entries for this book’s pages.
            </SheetDescription>
            {body}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

type HistoryEntry = { note: ColoringPageProgressNoteDTO; page: ColoringPageDTO };

export function ColoringBookHistoryEntries({
  bookId,
  isMystery,
  pages,
  returnTo,
  notes,
}: Omit<BookHistoryProps, 'accountId'> & { notes: ColoringPageProgressNoteDTO[] }) {
  const [grid, setGrid] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const backToGrid = useRef<HTMLButtonElement>(null);
  const gridPosition = useRef<{ noteId: string; top: number } | null>(null);
  const headings = useRef(new Map<string, HTMLHeadingElement>());
  const photoButtons = useRef(new Map<string, HTMLButtonElement>());
  const pagesById = new Map(pages.map(page => [page.id, page]));
  const months = new Map<string, HistoryEntry[]>();

  for (const note of notes) {
    const page = pagesById.get(note.pageId);
    if (!page || (isMystery && !page.revealedSubject?.trim())) continue;
    if (grid && !note.imageUrl) continue;
    const month = formatNoteDate(note.date, 'yyyy-MM');
    const entry = { note, page };
    const group = months.get(month);
    if (group) group.push(entry);
    else months.set(month, [entry]);
  }

  const photoEntry = selected
    ? [...months.values()].flat().find(entry => entry.note.id === selected)
    : undefined;

  const previewing = Boolean(photoEntry);
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    if (previewing) {
      scroll.scrollTop = 0;
      backToGrid.current?.focus({ preventScroll: true });
    } else if (gridPosition.current) {
      scroll.scrollTop = gridPosition.current.top;
      photoButtons.current.get(gridPosition.current.noteId)?.focus({ preventScroll: true });
      gridPosition.current = null;
    }
  }, [previewing]);

  const renderEntry = ({ note, page }: HistoryEntry) => (
    <article key={note.id} className="min-w-0 space-y-2 pb-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <Link
          className={textLinkActionClass}
          to={getColoringPageDetailPath(bookId, page.id, returnTo)}
        >
          Page {page.pageNumber}
        </Link>
        <time dateTime={note.date.slice(0, 10)} className="text-muted-foreground text-sm">
          {formatNoteDate(note.date, 'MMMM d, yyyy')}
        </time>
      </div>
      {note.imageUrl && (
        <ImageGallery
          imageUrl={note.imageUrl}
          previewUrl={photoPreviewUrl(note.imageUrl)}
          alt={`Page ${page.pageNumber} progress from ${formatNoteDate(note.date, 'MMMM d, yyyy')}`}
          naturalPreview
          size="full"
        />
      )}
      {note.content && <MarkdownContent content={note.content} />}
    </article>
  );

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 px-4 pb-2">
        <select
          aria-label="Jump to month"
          value=""
          disabled={!months.size || Boolean(photoEntry)}
          className="border-border bg-background focus-visible:ring-ring min-h-11 max-w-full rounded-md border px-2 text-sm focus-visible:ring-2"
          onChange={event => {
            const heading = headings.current.get(event.target.value);
            heading?.scrollIntoView?.({ block: 'start' });
            heading?.focus({ preventScroll: true });
          }}
        >
          <option value="">Jump to month</option>
          {[...months].map(([month, items]) => (
            <option key={month} value={month}>
              {formatNoteDate(items[0].note.date, 'MMMM yyyy')}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() => {
            setGrid(!grid);
            setSelected(null);
            gridPosition.current = null;
            if (scrollRef.current) scrollRef.current.scrollTop = 0;
          }}
        >
          {grid ? <List aria-hidden="true" /> : <Grid2X2 aria-hidden="true" />}
          {grid ? 'Feed' : 'Grid'}
        </Button>
      </div>
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {photoEntry && (
          <div>
            <button
              ref={backToGrid}
              type="button"
              className={cn(buttonVariants({ variant: 'ghost' }), 'min-h-11 px-2')}
              onClick={() => setSelected(null)}
            >
              Back to grid
            </button>
            {renderEntry(photoEntry)}
          </div>
        )}
        <div hidden={Boolean(photoEntry)} className="space-y-4">
          {months.size === 0 && (
            <p className="text-muted-foreground pt-2 text-sm">
              {grid ? 'No page progress photos yet.' : 'No page progress to show.'}
            </p>
          )}
          {[...months].map(([month, entries]) => (
            <section key={month} className="space-y-2">
              <h3
                ref={element => {
                  if (element) headings.current.set(month, element);
                  else headings.current.delete(month);
                }}
                tabIndex={-1}
                className="text-muted-foreground text-sm font-semibold"
              >
                {formatNoteDate(entries[0].note.date, 'MMMM yyyy')}
              </h3>
              {grid ? (
                <div className="grid grid-cols-3 gap-2">
                  {entries.map(({ note, page }) => (
                    <button
                      key={note.id}
                      ref={element => {
                        if (element) photoButtons.current.set(note.id, element);
                        else photoButtons.current.delete(note.id);
                      }}
                      type="button"
                      aria-label={`View page ${page.pageNumber} progress from ${formatNoteDate(note.date, 'MMMM d, yyyy')}`}
                      className="bg-card focus-visible:ring-ring relative aspect-square overflow-hidden rounded-md focus-visible:ring-2"
                      onClick={() => {
                        gridPosition.current = {
                          noteId: note.id,
                          top: scrollRef.current?.scrollTop ?? 0,
                        };
                        setSelected(note.id);
                      }}
                    >
                      <PrivateFileImage
                        src={photoThumbnailUrl(note.imageUrl!)}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      <span className="bg-background/90 absolute right-1 bottom-1 rounded px-1 text-xs font-semibold">
                        {page.pageNumber}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                entries.map(renderEntry)
              )}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
