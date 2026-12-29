import { useId, useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Check, ChevronDown, Layers, LibraryBig } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { useMobileDevice } from '@/hooks/use-mobile';
import { useKeyboardSafeViewportStyle } from '@/hooks/useKeyboardSafeViewportStyle';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { Mosaic } from './CollectionArtwork';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { listCollectionShelf } from '@/services/pocketbase/libraryCollections.service';
import { useAuth } from '@/hooks/useAuth';
import useDebounce from '@/hooks/useDebounce';
import { collectionDateRange, craftCounts, maxCollectionSelection } from './libraryCollectionModel';
import { useCollectionScope } from '@/hooks/queries/useCollectionScope';
import { collectionsEnabled } from './flags';

type Selection = string[] | null;

interface FilterProps {
  value: Selection;
  onChange: (value: Selection) => void;
  summary?: ReactNode;
}

export function CollectionFilter({ value, onChange, summary }: FilterProps) {
  const label = useId();
  const user = useAuth().user?.id ?? '';
  const verticals = useEnabledVerticals(user || undefined);
  const visibility = {
    kits: verticals.diamond_painting,
    pages: verticals.coloring_books,
    history: false,
  };
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { isPhone } = useMobileDevice();
  const viewport = useKeyboardSafeViewportStyle(isPhone && open);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search.trim(), 200);
  const q = search.trim() ? debounced : '';
  const scope = useCollectionScope(value);
  const options = useInfiniteQuery({
    queryKey: ['collections', user, 'options', q, visibility],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listCollectionShelf(user, pageParam, q, visibility, signal),
    getNextPageParam: (last, pages) =>
      pages.length < last.totalPages ? pages.length + 1 : undefined,
    ...queryFreshness('activity'),
    enabled: !verticals.isLoading && !!user && collectionsEnabled(),
  });
  if (!collectionsEnabled()) return null;
  if (!open && value === null && (options.isPending || options.data?.pages[0]?.totalItems === 0))
    return null;

  const title =
    value === null
      ? 'Entire Library'
      : !value.length
        ? 'Choose collections'
        : scope.isError
          ? 'Collection unavailable'
          : value.length === 1
            ? (scope.collections[0]?.name ?? 'Loading collection…')
            : value.length + ' collections selected';
  const rows = options.data?.pages.flatMap(page => page.items) ?? [];
  const full = (value?.length ?? 0) >= maxCollectionSelection;
  const close = () => {
    setSearch('');
    setOpen(false);
  };

  const trigger = (
    <Button
      ref={triggerRef}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={isPhone ? () => setOpen(true) : undefined}
      type="button"
      variant="outline"
      size="touch"
      aria-labelledby={label + ' ' + label + '-value'}
      className="w-full min-w-0 justify-start px-3"
    >
      <Layers aria-hidden className="text-primary" />
      <span id={label + '-value'} className="truncate">
        {title}
      </span>
      <ChevronDown aria-hidden className="ml-auto" />
    </Button>
  );
  const choices = (
    <>
      {(options.hasNextPage || search || q || rows.length > 10) && (
        <Input
          type="search"
          className="shrink-0"
          placeholder="Search collections"
          aria-label="Search collections"
          value={search}
          onChange={event => setSearch(event.target.value)}
          maxLength={80}
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="touch"
        className="aria-pressed:bg-primary/10 justify-start px-3"
        aria-pressed={value === null}
        onClick={() => onChange(null)}
      >
        <LibraryBig aria-hidden /> Entire Library
        {value === null && <Check className="text-primary ml-auto" aria-hidden />}
      </Button>
      {scope.remaining && (
        <Button type="button" variant="link" onClick={() => onChange(scope.remaining)}>
          Remove unavailable collections
        </Button>
      )}
      <div className="divide-border min-h-0 divide-y overflow-y-auto overscroll-contain border-y">
        {options.isPending && (
          <p role="status" className="p-3 text-sm">
            Loading collections…
          </p>
        )}
        {options.isError && (
          <Button type="button" variant="link" onClick={() => void options.refetch()}>
            Retry loading collections
          </Button>
        )}
        {options.isSuccess && !rows.length && (
          <p className="p-3 text-sm">{q ? 'No matching collections' : 'No collections yet'}</p>
        )}
        {rows.map(row => {
          const checked = value?.includes(row.id) ?? false;
          return (
            <button
              key={row.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              disabled={full && !checked}
              className="aria-checked:bg-primary/10 hover:bg-accent focus-visible:ring-ring flex min-h-12 w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-inset disabled:opacity-50"
              onClick={() =>
                onChange(
                  checked ? (value ?? []).filter(id => id !== row.id) : [...(value ?? []), row.id]
                )
              }
            >
              <Mosaic items={row.covers} className="size-11 shrink-0 rounded-md" />
              <span className="min-w-0 grow">
                <span className="block font-medium wrap-anywhere">{row.name}</span>
                <span className="text-muted-foreground block text-xs">
                  {craftCounts(row.projectCount, row.pageCount)}
                </span>
                {row.start_day && (
                  <span className="text-muted-foreground block text-xs">
                    {collectionDateRange(row)}
                  </span>
                )}
              </span>
              <span
                className={
                  checked
                    ? 'bg-primary text-primary-foreground shrink-0 rounded-sm'
                    : 'size-4 shrink-0 rounded-sm border border-current'
                }
              >
                {checked && <Check aria-hidden size={16} />}
              </span>
            </button>
          );
        })}
        {options.hasNextPage && (
          <Button
            type="button"
            variant="link"
            disabled={options.isFetchingNextPage}
            onClick={() => void options.fetchNextPage()}
          >
            Show more
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 pl-3 text-sm">
        <div role="status" className="min-w-0">
          {value !== null && <span className="block font-medium">{value.length} selected</span>}
          {summary && <span className="text-muted-foreground block">{summary}</span>}
        </div>
        <Button type="button" size="touch" onClick={close}>
          Done
        </Button>
      </div>
    </>
  );
  const changeOpen = (next: boolean) => (next ? setOpen(true) : close());
  return (
    <div className="ph-no-capture min-w-0 space-y-1.5 text-sm">
      <span className="font-medium" id={label}>
        Collections
      </span>
      {isPhone ? (
        <>
          {trigger}
          <Drawer
            open={open}
            onOpenChange={changeOpen}
            shouldScaleBackground={false}
            repositionInputs={false}
          >
            <DrawerContent
              aria-describedby={undefined}
              className="ph-no-capture mt-0 gap-2 overflow-hidden px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              style={{
                ...viewport,
                height: 'auto',
                maxHeight: `min(90dvh, ${viewport.maxHeight})`,
              }}
              onCloseAutoFocus={event => {
                event.preventDefault();
                triggerRef.current?.focus({ preventScroll: true });
              }}
            >
              <DrawerTitle className="px-3 py-2">Collections</DrawerTitle>
              {choices}
            </DrawerContent>
          </Drawer>
        </>
      ) : (
        <Popover open={open} onOpenChange={changeOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent
            align="start"
            collisionPadding={12}
            aria-label="Collections"
            className="ph-no-capture flex max-h-[min(28rem,var(--radix-popover-content-available-height))] w-[max(17rem,var(--radix-popover-trigger-width))] max-w-[calc(100vw-24px)] flex-col overflow-hidden p-1.5"
          >
            {choices}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
