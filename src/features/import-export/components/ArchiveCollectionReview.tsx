import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { collectionDateRange } from '@/features/collections/libraryCollectionModel';
import type { CollectionMembershipReview } from '@/features/import-export/archive/restoreArchiveCollections';
import type { ArchiveCollectionMemberRef } from '../archive/types';
import { useScrollReveal } from '@/hooks/useScrollReveal';
import { pluralize } from './importDisplay';

function Thumbnail({ load }: { load: () => Promise<Blob | undefined> }) {
  const { ref, isVisible } = useScrollReveal();
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    if (!isVisible) return;
    let disposed = false;
    let url: string | undefined;
    void load()
      .then(blob => {
        if (!disposed && blob) {
          url = URL.createObjectURL(blob);
          setSrc(url);
        }
      })
      .catch(() => {
        // An unreadable preview must not prevent reviewing a matched item.
      });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [isVisible, load]);
  return (
    <div ref={ref} className="size-11 shrink-0">
      {src && (
        <img
          alt=""
          className="size-full rounded-md object-cover"
          src={src}
          onError={() => setSrc(undefined)}
        />
      )}
    </div>
  );
}

export function ArchiveCollectionReview({
  review,
  decide,
}: {
  review: CollectionMembershipReview;
  decide: (selected: readonly ArchiveCollectionMemberRef[]) => void;
}) {
  const [visible, setVisible] = useState(30);
  const { archived, saved, additions, keptMembershipCount, unavailableMembershipCount } = review;
  const all = () => new Set(additions.map(item => item.ref));
  const [selected, setSelected] = useState(all);
  const differences = [
    ['Name', saved.name, archived.name],
    ['Description', saved.description, archived.description],
    ['Dates', collectionDateRange(saved), collectionDateRange(archived)],
  ].filter(([, current, previous]) => current !== previous);
  return (
    <Dialog open>
      <DialogContent
        className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] overflow-hidden p-4 sm:p-6"
        showCloseButton={false}
        onPointerDownOutside={event => event.preventDefault()}
        onEscapeKeyDown={event => event.preventDefault()}
      >
        <div className="space-y-3 overflow-y-auto px-1 text-sm wrap-anywhere">
          <DialogHeader>
            <DialogTitle>Add items to {saved.name}?</DialogTitle>
            <DialogDescription>
              Your current details
              {keptMembershipCount ? ` and ${pluralize(keptMembershipCount, 'item')}` : ''} will
              stay the same. Choose what to add from the backup.
            </DialogDescription>
          </DialogHeader>
          {differences.length > 0 && (
            <details>
              <summary className="cursor-pointer py-3 font-medium">
                Compare collection details
              </summary>
              {differences.map(([field, current, previous]) => (
                <div key={field} className="mb-2">
                  <p className="font-medium">{field}</p>
                  <p>Current: {current || 'None'}</p>
                  <p className="text-muted-foreground">Backup: {previous || 'None'}</p>
                </div>
              ))}
            </details>
          )}
          {unavailableMembershipCount > 0 && (
            <p>
              {pluralize(unavailableMembershipCount, 'item')} could not be matched to a kit or page.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setSelected(new Set())}
            >
              Clear all
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setSelected(all())}
            >
              Select all
            </Button>
          </div>
          <ul className="divide-border divide-y">
            {additions.slice(0, visible).map(({ ref, kind, label, thumbnail }) => (
              <li key={ref}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                  <Checkbox
                    checked={selected.has(ref)}
                    onCheckedChange={checked => {
                      const next = new Set(selected);
                      if (checked) next.add(ref);
                      else next.delete(ref);
                      setSelected(next);
                    }}
                  />
                  {thumbnail && <Thumbnail load={thumbnail} />}
                  <span>
                    {label}
                    <span className="text-muted-foreground block text-xs">
                      {kind === 'project' ? 'Diamond painting' : 'Coloring page'}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {visible < additions.length && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setVisible(count => count + 30)}
            >
              Show more items
            </Button>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => decide([])}>
            Skip all
          </Button>
          <Button
            type="button"
            className="min-h-11"
            disabled={!selected.size}
            onClick={() => decide([...selected])}
          >
            Add {pluralize(selected.size, 'item')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
