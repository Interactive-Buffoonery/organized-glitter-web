import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Search, X, ChevronRight } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { useNoteTargets } from '@/hooks/queries/useNoteTargets';
import { useColoringBooks } from '@/hooks/queries/coloring/useColoringBooks';
import { useAppReady } from '@/hooks/useAppReady';
import { pbFilter } from '@/services/pocketbase/base/filtering';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { focusWhenRootInteractive } from '@/utils/focusWhenRootInteractive';
import MainLayout from '@/components/layout/MainLayout';
import ProjectThumbnail from '@/components/dashboard/ProjectThumbnail';

export default function SearchLibrary() {
  useAppReady();
  const { user } = useAuth();
  const verticals = useEnabledVerticals(user?.id);
  const cache = useQueryClient();
  const searchKey = ['preview-search', user?.id, useLocation().key];
  const [draft, setDraft] = useState(() => cache.getQueryData<string>(searchKey) ?? '');
  const searchInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (searchInput.current?.value === '') return focusWhenRootInteractive(searchInput.current);
  }, []);
  const [term, setTerm] = useState(draft.trim());
  useEffect(() => {
    const timer = setTimeout(() => setTerm(draft.trim()), 220);
    return () => clearTimeout(timer);
  }, [draft]);
  const ready = !verticals.isLoading && (term.length === 0 || term.length >= 2);
  const targets = useNoteTargets({ verticals, searchTerm: term, enabled: ready });
  const books = useColoringBooks(
    ready && verticals.coloring_books && user && term
      ? {
          userId: user.id,
          filter: pbFilter('title ~ {:term}', { term }),
          sort: 'title',
        }
      : undefined
  );
  const busy =
    draft.trim() !== term || verticals.isLoading || targets.isLoading || (term && books.isLoading);
  const results = [
    ...(term && verticals.coloring_books && !books.isPlaceholderData
      ? (books.data?.items ?? [])
      : []
    ).map(book => ({
      id: book.id,
      href: '/coloring/' + book.id,
      title: book.title,
      subtitle: 'Coloring book',
      thumbnailUrl: ColoringService.getCoverThumbnailUrl(book) || null,
    })),
    ...(targets.data ?? []),
  ];
  return (
    <MainLayout currentPage="Search">
      <div className="mx-auto max-w-2xl px-4 py-4">
        <h1 className="font-handwritten mb-4 text-3xl">Search</h1>
        <div className="preview-search bg-card/70 flex min-h-11 items-center gap-3 rounded-xl border px-3">
          <Search size={19} aria-hidden />
          <input
            id="library-search"
            className="min-w-0 flex-1 bg-transparent py-2"
            ref={searchInput}
            enterKeyHint="search"
            aria-label="Search library"
            placeholder="Search your library"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          {draft && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setDraft('');
                searchInput.current?.focus();
              }}
            >
              <X size={18} />
            </button>
          )}
        </div>
        <h2 className="my-4 font-semibold" aria-live="polite">
          {busy
            ? 'Searching…'
            : !ready
              ? 'Enter at least two characters'
              : targets.isError || (term && books.isError)
                ? 'Could not load all results'
                : !term
                  ? 'In progress'
                  : results.length
                    ? 'Results'
                    : 'No matches'}
        </h2>
        {ready &&
          !busy &&
          results.map(
            row =>
              row.href && (
                <Link
                  className="preview-result flex items-center gap-3 border-b py-3"
                  to={row.href}
                  key={row.href}
                  state={{ from: 'search' }}
                  onClick={() => cache.setQueryData(searchKey, draft)}
                >
                  <div className="size-14 overflow-hidden rounded-xl">
                    <ProjectThumbnail title="" imageUrl={row.thumbnailUrl ?? undefined} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{row.title}</div>
                    <div className="text-muted-foreground truncate text-sm">{row.subtitle}</div>
                  </div>
                  <ChevronRight size={17} aria-hidden />
                </Link>
              )
          )}
      </div>
    </MainLayout>
  );
}
