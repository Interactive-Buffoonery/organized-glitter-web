import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { noteSourceKey } from './noteArchive';
import { SourceCover } from './NotesFeedItem';

interface ProjectProps {
  projects: Note[];
  selected: string;
  onSelect: (id: string) => void;
}

export function ProjectPicker({ projects, selected, onSelect }: ProjectProps) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const matches = projects.filter(item =>
    item.source.title.toLowerCase().includes(term.trim().toLowerCase())
  );
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        setTerm('');
      }}
    >
      <DialogTrigger asChild>
        <button type="button" className="text-link min-h-11 text-sm font-semibold hover:underline">
          All projects
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[80dvh] grid-rows-[auto_auto_minmax(0,1fr)]"
      >
        <DialogTitle>All projects</DialogTitle>
        <Input
          type="search"
          aria-label="Find a project or book"
          placeholder="Find a project or book"
          value={term}
          onChange={event => setTerm(event.target.value)}
        />
        <div className="divide-border divide-y overflow-y-auto">
          {matches.map(item => (
            <button
              type="button"
              key={noteSourceKey(item)}
              aria-pressed={noteSourceKey(item) === selected}
              onClick={() => {
                onSelect(noteSourceKey(item));
                setOpen(false);
                setTerm('');
              }}
              className="hover:text-link aria-pressed:text-link flex w-full items-center gap-3 py-2 text-left wrap-anywhere"
            >
              <SourceCover item={item} />
              {item.source.title}
            </button>
          ))}
          {!matches.length && <p>No matching projects.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectStrip({ projects, selected, onSelect }: ProjectProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const update = () => {
      const prev = row.scrollLeft > 2,
        next = row.scrollWidth - row.clientWidth - row.scrollLeft > 2;
      setEdges(old => (old.prev === prev && old.next === next ? old : { prev, next }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener('scroll', update);
    return () => {
      observer.disconnect();
      row.removeEventListener('scroll', update);
    };
  }, [projects]);
  const arrow = (prev: boolean) => {
    const Icon = prev ? ChevronLeft : ChevronRight;
    return (
      <button
        type="button"
        className={cn(
          'bg-card hover:text-link absolute top-9 z-10 hidden size-9 items-center justify-center rounded-full shadow-md sm:flex',
          prev ? '-left-3' : '-right-3'
        )}
        aria-label={prev ? 'Previous projects' : 'More projects'}
        onClick={() => {
          const row = ref.current;
          if (row) row.scrollBy({ left: (prev ? -1 : 1) * row.clientWidth * 0.85 });
        }}
      >
        <Icon className="size-5" />
      </button>
    );
  };
  return (
    <div className="relative">
      {edges.prev && arrow(true)}
      <div
        ref={ref}
        className="flex snap-x [scrollbar-width:none] gap-2 overflow-x-auto overscroll-x-contain py-4 motion-safe:scroll-smooth sm:gap-4"
      >
        {projects.map(item => (
          <button
            type="button"
            key={noteSourceKey(item)}
            title={item.source.title}
            aria-pressed={noteSourceKey(item) === selected}
            className="group aria-pressed:text-link flex w-[70px] shrink-0 snap-start flex-col items-center gap-2 text-xs font-medium sm:w-[82px] sm:text-[13px]"
            onClick={() => onSelect(noteSourceKey(item) === selected ? 'all' : noteSourceKey(item))}
          >
            <span className="group-hover:ring-primary group-aria-pressed:ring-primary ring-offset-background inline-flex rounded-full ring-offset-2 group-hover:ring-2 group-aria-pressed:ring-2">
              <SourceCover item={item} large />
            </span>
            <span className="w-full truncate">{item.source.title}</span>
          </button>
        ))}
      </div>
      {edges.next && arrow(false)}
    </div>
  );
}
