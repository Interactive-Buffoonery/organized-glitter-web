import { useState } from 'react';

import { Button } from '@/components/ui/button';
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
import { pluralize } from './importDisplay';

export function ArchiveCollectionReview({
  review,
  decide,
}: {
  review: CollectionMembershipReview;
  decide: (approved: boolean) => void;
}) {
  const [visible, setVisible] = useState(30);
  const { archived, saved, additions, keptMembershipCount, unavailableMembershipCount } = review;
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) decide(false);
      }}
    >
      <DialogContent
        className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>Review collection memberships</DialogTitle>
          <DialogDescription>
            Keep your saved collection and its {pluralize(keptMembershipCount, 'membership')}.
            Choose whether to add {pluralize(additions.length, 'missing membership')} from this
            backup.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 overflow-y-auto text-sm">
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['Saved collection', saved],
                ['In the backup', archived],
              ] as const
            ).map(([label, collection]) => (
              <div key={label} className="min-w-0 break-words">
                <p className="font-medium">{label}</p>
                <p>{collection.name}</p>
                {collection.description && <p>{collection.description}</p>}
                <p className="text-muted-foreground">
                  {collectionDateRange(collection) || 'No dates'}
                </p>
              </div>
            ))}
          </div>
          <ul className="list-disc space-y-1 pl-5 break-words">
            {additions.slice(0, visible).map(({ kind, label }, index) => (
              <li key={`${kind}:${index}`}>
                {label} ({kind === 'project' ? 'diamond project' : 'coloring page'})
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
              Show more memberships
            </Button>
          )}
          {unavailableMembershipCount > 0 && (
            <p>
              {pluralize(unavailableMembershipCount, 'membership')} could not be matched to a
              project or page.
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => decide(false)}
          >
            Skip additions
          </Button>
          <Button type="button" className="min-h-11" onClick={() => decide(true)}>
            Add missing memberships
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
