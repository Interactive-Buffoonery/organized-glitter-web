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
