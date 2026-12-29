import { Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { memberKey } from './libraryCollectionModel';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { LibraryArtworkPlaceholder } from '@/components/library/LibraryArtworkPlaceholder';
import type { CollectionTarget } from '@/services/pocketbase/libraryCollections.service';

export function CollectionArtwork({ item }: { item: CollectionTarget }) {
  return item.image ? (
    <PrivateFileImage
      src={item.image}
      alt=""
      loading="lazy"
      decoding="async"
      className="size-full object-cover"
    />
  ) : (
    <LibraryArtworkPlaceholder kind={item.kind === 'project' ? 'kit' : 'book'} />
  );
}

export function Mosaic({ items, className }: { items: CollectionTarget[]; className?: string }) {
  const covers = items.slice(0, 4);
  return (
    <span
      aria-hidden
      className={cn(
        'bg-secondary grid aspect-square gap-0.5 overflow-hidden',
        covers.length > 1 && 'grid-cols-2',
        covers.length > 2 && 'grid-rows-2',
        className
      )}
    >
      {covers.length === 0 && <Layers className="text-primary size-1/3 place-self-center" />}
      {covers.map((item, index) => (
        <span
          key={memberKey(item)}
          className={cn(
            'min-h-0 min-w-0 overflow-hidden',
            covers.length === 3 && index === 0 && 'row-span-2'
          )}
        >
          <CollectionArtwork item={item} />
        </span>
      ))}
    </span>
  );
}
