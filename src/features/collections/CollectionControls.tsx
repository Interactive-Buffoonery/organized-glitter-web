import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { collectionsEnabled } from './flags';

export function CollectionEntry({ className, entryId }: { className?: string; entryId?: string }) {
  const location = useLocation();
  if (!collectionsEnabled()) return null;
  return (
    <Button
      asChild
      variant="outline"
      className={cn(
        'min-h-11 gap-1 px-1 text-sm max-[360px]:gap-0 max-[360px]:text-xs lg:min-h-9',
        className
      )}
    >
      <Link
        id={entryId}
        to="/collections"
        state={{ returnTo: location.pathname + location.search, collectionHistory: true }}
      >
        Collections <ChevronRight className="size-4 shrink-0" aria-hidden />
      </Link>
    </Button>
  );
}

export function CollectionBack({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className="-ml-2">
      <ArrowLeft aria-hidden />
      {label}
    </Button>
  );
}

export function CollectionPager({
  page,
  label = 'Results pages',
  totalPages,
  onChange,
}: {
  page: number;
  label?: string;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages < 2 && page === 1) return null;
  return (
    <nav aria-label={label} className="flex items-center justify-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Previous results"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <span className="text-muted-foreground text-sm">
        Page {page} of {Math.max(page, totalPages)}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Next results"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight aria-hidden />
      </Button>
    </nav>
  );
}

export function CollectionLoadError({ label, retry }: { label: string; retry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="status">
      <span>{label}</span>
      <Button type="button" size="sm" variant="outline" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}

export function CollectionDialog({
  title,
  description,
  children,
  onClose,
  onCloseAutoFocus,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        layout="keyboard-safe"
        className="max-h-[85dvh] overflow-y-auto sm:max-w-lg"
        onCloseAutoFocus={onCloseAutoFocus}
        {...(!description && { 'aria-describedby': undefined })}
      >
        <DialogHeader className="pr-10">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
