import { Grid2X2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type PhotoRequest = { mode: 'browse' | 'choose'; noteId?: string };

export function ArtworkActions({
  kind,
  onOpen,
}: {
  kind: 'kit' | 'page';
  onOpen: (request: PhotoRequest) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-4 pt-1 sm:px-0">
      <Button
        type="button"
        variant="link"
        className="min-h-11 px-0"
        onClick={() => onOpen({ mode: 'browse' })}
      >
        <Grid2X2 />
        Photos
      </Button>
      <Button
        type="button"
        variant="link"
        className="min-h-11 px-0"
        onClick={() => onOpen({ mode: 'choose' })}
      >
        {kind === 'kit' ? 'Change cover' : 'Change main photo'}
      </Button>
    </div>
  );
}
