import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { getNotesMonthAnchorId, type NotesFeedMonthGroup } from './groupItemsByMonth';

export interface ArchiveControls {
  search: string;
  onSearch: (term: string) => void;
  groups: NotesFeedMonthGroup[];
  onJump: (key: string) => void;
}

export function NotesSearch({ search, onSearch }: Pick<ArchiveControls, 'search' | 'onSearch'>) {
  return (
    <div className="relative block">
      <Search aria-hidden className="text-muted-foreground absolute top-3 left-3 size-4" />
      <Input
        type="search"
        className="bg-card/60 h-10 rounded-full pl-9"
        placeholder="Search notes"
        aria-label="Search notes"
        value={search}
        onChange={e => onSearch(e.target.value)}
      />
    </div>
  );
}

function pageScrollY() {
  const end = document.documentElement.scrollHeight - window.innerHeight;
  return Math.max(0, Math.min(window.scrollY, end));
}

export function NotesSidebar({ jumping, ...controls }: ArchiveControls & { jumping: boolean }) {
  const sidebar = useRef<HTMLElement>(null);
  const months = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rail = sidebar.current;
    const viewport = months.current;
    const list = content.current;
    if (!rail || !viewport || !list || typeof ResizeObserver === 'undefined') return;

    // Reserve enough page travel for every month, even with a short filtered feed.
    const observer = new ResizeObserver(() => {
      rail.style.minHeight = `${viewport.offsetTop + list.offsetHeight}px`;
    });
    observer.observe(list);

    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    // A month jump replaces the feed window. Keep the selected button in place
    // and resume following the page from its new position.
    const viewport = months.current;
    if (!viewport || jumping) return;
    let previous = pageScrollY();
    const followPage = () => {
      const current = pageScrollY();
      if (viewport.clientHeight) {
        viewport.scrollTop = current === 0 ? 0 : viewport.scrollTop + current - previous;
      }
      previous = current;
    };
    window.addEventListener('scroll', followPage, { passive: true });
    return () => window.removeEventListener('scroll', followPage);
  }, [jumping]);

  return (
    <aside ref={sidebar} className="notes-sidebar relative col-start-1 row-start-1 hidden lg:block">
      <div className="notes-sidebar-content sticky flex flex-col pt-2">
        <div className="shrink-0 px-1 pb-1">
          <NotesSearch {...controls} />
        </div>
        <div ref={months} className="overflow-hidden">
          <div ref={content} className="flow-root px-1 pb-1">
            <MonthIndex {...controls} />
          </div>
        </div>
      </div>
    </aside>
  );
}

export function MonthIndex({ groups, onJump }: Pick<ArchiveControls, 'groups' | 'onJump'>) {
  const [active, setActive] = useState('');
  useEffect(() => {
    const update = () => {
      let current = '';
      let currentTop: number | undefined;
      const headerHeight =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--site-header-total-height')
        ) || 76;
      for (const group of groups) {
        const el = document.getElementById(getNotesMonthAnchorId(group.key));
        if (!el) continue;
        if (!current) current = group.key;
        const top = el.getBoundingClientRect().top;
        if (top > headerHeight + 24) break;
        // When several months start in one photo row, highlight the first.
        if (top === currentTop) continue;
        currentTop = top;
        current = group.key;
      }
      setActive(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [groups]);
  if (!groups.length) return null;
  return (
    <nav aria-label="Jump to month" className="mt-7">
      <h3 className="mb-3 text-base font-bold">Jump to month</h3>
      {groups.map(({ key, label }, i) => {
        const year = key.slice(0, 4);
        return (
          <div key={key}>
            {groups[i - 1]?.key.slice(0, 4) !== year && (
              <div className="text-muted-foreground mt-4 mb-1 text-sm font-semibold">{year}</div>
            )}
            <button
              type="button"
              aria-label={label}
              aria-current={active === key ? 'location' : undefined}
              className="notes-month text-muted-foreground hover:text-link border-border relative block min-h-9 w-full border-l pl-4 text-left pointer-coarse:min-h-11"
              onClick={() => {
                // Consecutive jumps can replace the photos without scrolling.
                setActive(key);
                onJump(key);
              }}
            >
              {label.replace(year, '').trim()}
            </button>
          </div>
        );
      })}
    </nav>
  );
}
