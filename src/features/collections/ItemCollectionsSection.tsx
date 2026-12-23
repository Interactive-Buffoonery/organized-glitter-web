import { lazy, Suspense, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { SectionHeading } from '@/components/shared/Section';
import { useItemCollections } from '@/hooks/queries/useLibraryCollections';
import { CollectionLoadError } from './CollectionControls';
import type { ItemCollectionTarget } from './ItemCollectionEditor';

const ItemCollectionEditor = lazy(() => import('./ItemCollectionEditor'));

export function ItemCollectionsSection({
  user,
  item,
}: {
  user: string;
  item: ItemCollectionTarget;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const memberships = useItemCollections(user, { kind: item.kind, id: item.id });
  return (
    <section className="border-border/60 min-w-0 border-t pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading>Collections</SectionHeading>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={event => {
            trigger.current = event.currentTarget;
            setOpen(true);
          }}
        >
          <Layers aria-hidden /> Manage
        </Button>
      </div>
      {memberships.isError ? (
        <CollectionLoadError
          label="Could not load collections."
          retry={() => void memberships.refetch()}
        />
      ) : memberships.isPending ? (
        <p role="status" className="text-muted-foreground text-sm">
          Loading collections…
        </p>
      ) : memberships.data.length > 0 ? (
        <ul className="mt-1 space-y-1">
          {memberships.data.map(collection => (
            <li key={collection.id}>
              <Link
                className="text-link inline-flex items-center text-sm font-medium wrap-anywhere hover:underline pointer-coarse:min-h-11"
                to={`/collections/${collection.id}`}
              >
                {collection.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">No collections yet.</p>
      )}
      {open && (
        <Suspense fallback={<span role="status">Loading collections…</span>}>
          <ItemCollectionEditor
            user={user}
            item={item}
            onClose={() => setOpen(false)}
            onCloseAutoFocus={event => {
              event.preventDefault();
              trigger.current?.focus({ preventScroll: true });
            }}
          />
        </Suspense>
      )}
    </section>
  );
}
