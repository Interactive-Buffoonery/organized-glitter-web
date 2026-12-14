/**
 * Controlled search component with local buffered commits
 * @author @serabi
 * @created 2025-07-09
 */

import React, {
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
  startTransition,
} from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Loader2, Search } from 'lucide-react';
import {
  MIN_PROJECT_SEARCH_LENGTH,
  normalizeProjectSearchTerm,
} from '@/features/dashboard/dashboard.constants';

interface SearchProjectsProps {
  searchAllFields: boolean;
  onScopeChange: (allFields: boolean) => void;
  searchTerm: string;
  resetVersion: number;
  onSearchChange: (term: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  isPending?: boolean; // Show loading state during deferred search
}

const SearchProjects = ({
  searchAllFields,
  onScopeChange,
  searchTerm,
  resetVersion,
  onSearchChange,
  inputRef,
  isPending,
}: SearchProjectsProps) => {
  // Local input state to avoid global churn on every keystroke
  const [local, setLocal] = useState(searchTerm || '');
  const lastRequestedTerm = useRef<string | null>(null);
  const previousResetVersion = useRef(resetVersion);
  // Keep local in sync if parent changes searchTerm externally
  useEffect(() => {
    if (resetVersion !== previousResetVersion.current) {
      previousResetVersion.current = resetVersion;
      lastRequestedTerm.current = null;
      setLocal(searchTerm);
      return;
    }
    if (searchTerm === lastRequestedTerm.current) {
      lastRequestedTerm.current = null;
      return;
    }
    setLocal(prev => (prev !== searchTerm ? searchTerm : prev));
  }, [searchTerm, resetVersion]);

  // Defer heavy updates and debounce before committing to global state
  const deferred = useDeferredValue(local);
  const isTooShort = local.trim().length > 0 && local.trim().length < MIN_PROJECT_SEARCH_LENGTH;

  useEffect(() => {
    if (deferred !== local) return;

    const t = setTimeout(() => {
      const nextSearch = normalizeProjectSearchTerm(deferred);
      if (nextSearch !== searchTerm) {
        lastRequestedTerm.current = nextSearch;
        startTransition(() => onSearchChange(nextSearch));
      }
    }, 350);
    return () => clearTimeout(t);
  }, [deferred, local, onSearchChange, searchTerm]);

  const scope = searchAllFields ? 'Titles, notes and kit links' : 'Titles only';
  const inputId = useId();
  const helpId = useId();

  return (
    <div>
      <label htmlFor={inputId} className="sr-only">
        Search projects
      </label>
      <div className="bg-background border-input focus-within:border-primary flex h-12 items-center rounded-md border-2 shadow-xs">
        {isPending ? (
          <Loader2
            className="text-muted-foreground ml-3 size-4 shrink-0 animate-spin"
            aria-hidden
          />
        ) : (
          <Search className="text-muted-foreground ml-3 size-4 shrink-0" aria-hidden />
        )}
        <Input
          id={inputId}
          type="text"
          placeholder="Search projects"
          value={local}
          onChange={e => setLocal(e.target.value)}
          className="h-11 flex-1 border-0 px-2 text-base shadow-none focus-visible:ring-0 md:text-base dark:bg-transparent"
          aria-describedby={helpId}
          ref={inputRef}
        />
        <div className="border-border h-6 border-l" />
        <Select
          value={searchAllFields ? 'all' : 'title'}
          onValueChange={value => onScopeChange(value === 'all')}
        >
          <SelectTrigger
            aria-label={
              searchAllFields
                ? 'Search in: Titles + more (titles, notes and kit links)'
                : 'Search in: Titles only'
            }
            className="h-11 w-auto shrink-0 gap-2 border-0 bg-transparent px-3 font-medium max-[360px]:gap-1 max-[360px]:px-2"
          >
            {searchAllFields ? 'Titles + more' : 'Titles only'}
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem className="min-h-11" value="title">
              Titles only
            </SelectItem>
            <SelectItem className="min-h-11" value="all">
              Titles, notes and kit links
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div id={helpId} className="sr-only">
        Search in {scope.toLowerCase()}. Enter at least 2 characters to search.
      </div>
      {isTooShort && (
        <p className="text-muted-foreground mt-1 text-sm">Enter at least 2 characters to search.</p>
      )}
    </div>
  );
};

export default React.memo(SearchProjects);
