import { useEffect, useState } from 'react';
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

export function MonthIndex({ groups, onJump }: Pick<ArchiveControls, 'groups' | 'onJump'>) {
  const [active, setActive] = useState('');
  useEffect(() => {
    const update = () => {
      let current = '';
      const headerHeight =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--site-header-total-height')
        ) || 76;
      for (const group of groups) {
        const el = document.getElementById(getNotesMonthAnchorId(group.key));
        if (!el) continue;
        if (!current) current = group.key;
        if (el.getBoundingClientRect().top > headerHeight + 24) break;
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
              className="text-muted-foreground hover:text-link aria-[current=location]:text-link border-border aria-[current=location]:before:bg-primary relative block min-h-9 w-full border-l pl-4 text-left text-[15px] aria-[current=location]:font-bold aria-[current=location]:before:absolute aria-[current=location]:before:top-1/2 aria-[current=location]:before:-left-1 aria-[current=location]:before:size-2 aria-[current=location]:before:-translate-y-1/2 aria-[current=location]:before:rounded-full pointer-coarse:min-h-11"
              onClick={() => onJump(key)}
            >
              {label.replace(year, '').trim()}
            </button>
          </div>
        );
      })}
    </nav>
  );
}
