import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function RandomizerPageHeader({
  fromCollection,
  collectionName,
  backToCollections = false,
}: {
  fromCollection?: string;
  collectionName?: string;
  backToCollections?: boolean;
}) {
  const navigate = useNavigate();
  const backHref = fromCollection
    ? `/collections/${fromCollection}`
    : backToCollections
      ? '/collections'
      : '/dashboard';
  const backLabel = fromCollection
    ? collectionName || 'Back to collection'
    : backToCollections
      ? 'Back to Collections'
      : 'Back to Library';

  return (
    <header className="mb-4 sm:mb-6">
      <div className="mb-2 sm:mb-4">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 max-w-full gap-1.5 pointer-coarse:min-h-11"
        >
          <Link
            to={backHref}
            aria-label={fromCollection && collectionName ? `Back to ${collectionName}` : undefined}
            onClick={event => {
              if (
                fromCollection &&
                window.history.state?.idx > 0 &&
                event.button === 0 &&
                !event.metaKey &&
                !event.altKey &&
                !event.ctrlKey &&
                !event.shiftKey
              ) {
                event.preventDefault();
                void navigate(-1);
              }
            }}
          >
            <ChevronLeft className="size-4" />
            <span className="truncate">{backLabel}</span>
          </Link>
        </Button>
      </div>

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-handwritten text-3xl leading-tight tracking-tight md:text-4xl">
            Randomizer
          </h1>
        </div>
      </div>
    </header>
  );
}
