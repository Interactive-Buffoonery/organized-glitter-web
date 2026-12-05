import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Trash2 } from 'lucide-react';
import ImageGallery from '@/components/projects/ImageGallery';
import ProjectCoverImageEditor from '@/components/projects/ProjectCoverImageEditor';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/variants';
import { useProjectCoverAlbum } from '@/hooks/mutations/useProjectCoverAlbum';
import { resolveFileUrl } from '@/lib/pocketbase';
import { notifyError, notifySuccess } from '@/lib/notifications/notify';
import { cn } from '@/lib/utils';
import type { ProjectType } from '@/types/project';

const COVER_KEY = 'cover';
const SWIPE_THRESHOLD_PX = 40;

interface ViewerItem {
  key: string;
  url: string;
  thumbUrl: string;
}

export function ProjectCoverViewer({ project }: { project: ProjectType }) {
  const coverAlbum = useProjectCoverAlbum(project.id);
  const [selectedKey, setSelectedKey] = useState(COVER_KEY);
  const touchStartX = useRef<number | null>(null);

  const albumItems = (project.album ?? []).map(filename => ({
    key: filename,
    url: resolveFileUrl('projects', project.id, filename),
    thumbUrl: resolveFileUrl('projects', project.id, filename, '200x200'),
  }));
  const items: ViewerItem[] = project.imageUrl
    ? [{ key: COVER_KEY, url: project.imageUrl, thumbUrl: project.imageUrl }, ...albumItems]
    : albumItems;
  const hasAlbum = albumItems.length > 0;
  const canStep = items.length > 1;

  const activeIndex = Math.max(
    0,
    items.findIndex(item => item.key === selectedKey)
  );
  const active = items[activeIndex];

  const step = (delta: number) =>
    setSelectedKey(items[(activeIndex + delta + items.length) % items.length].key);

  if (!active) return null;
  const isCover = active.key === COVER_KEY;

  const run = async (
    command: Parameters<typeof coverAlbum.mutateAsync>[0],
    success: string,
    failure: string
  ) => {
    try {
      await coverAlbum.mutateAsync(command);
      setSelectedKey(COVER_KEY);
      notifySuccess(success);
    } catch (error) {
      notifyError(failure, error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <div>
      <div
        className="relative overflow-hidden sm:rounded-2xl"
        onTouchStart={event => {
          touchStartX.current = event.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={event => {
          const start = touchStartX.current;
          touchStartX.current = null;
          const end = event.changedTouches[0]?.clientX;
          if (!canStep || start === null || end === undefined) return;
          const dx = end - start;
          if (Math.abs(dx) >= SWIPE_THRESHOLD_PX) step(dx < 0 ? 1 : -1);
        }}
      >
        <ImageGallery
          key={active.url}
          imageUrl={active.url}
          alt={isCover ? project.title : `Previous cover of ${project.title}`}
          previewFit="contain"
          size="full"
          overlay={
            isCover ? undefined : (
              <span className="bg-background/85 text-foreground absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-medium shadow-sm backdrop-blur">
                Previous cover
              </span>
            )
          }
        />
        {isCover && (
          <div className="absolute top-3 right-3">
            <ProjectCoverImageEditor project={project} />
          </div>
        )}
        {canStep && (
          <>
            <Button
              type="button"
              variant="glass"
              size="icon-sm"
              className="absolute top-1/2 left-2 -translate-y-1/2"
              aria-label="Previous photo"
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              variant="glass"
              size="icon-sm"
              className="absolute top-1/2 right-2 -translate-y-1/2"
              aria-label="Next photo"
              onClick={() => step(1)}
            >
              <ChevronRight />
            </Button>
          </>
        )}
      </div>

      {!isCover && (
        <div className="mt-3 flex items-center gap-2 px-5 sm:px-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={coverAlbum.isPending}
            onClick={() =>
              void run(
                { type: 'set-cover', filename: active.key },
                'Cover updated. The previous cover is in the album.',
                'Failed to set cover'
              )
            }
          >
            {coverAlbum.isPending && <Loader2 className="animate-spin" />}
            Set as cover
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={coverAlbum.isPending}>
                <Trash2 />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this photo?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the photo from this kit&apos;s album.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className={buttonVariants({ variant: 'destructive' })}
                  onClick={() =>
                    void run(
                      { type: 'delete-photo', filename: active.key },
                      'Photo deleted',
                      'Failed to delete photo'
                    )
                  }
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2 overflow-x-auto px-5 pb-1 sm:px-0">
        {hasAlbum &&
          items.map(item => (
            <button
              key={item.key}
              type="button"
              aria-label={
                item.key === COVER_KEY
                  ? 'Show cover'
                  : `Show previous cover ${albumItems.indexOf(item) + 1}`
              }
              aria-current={item.key === active.key}
              onClick={() => setSelectedKey(item.key)}
              className={cn(
                'focus-visible:ring-ring size-14 shrink-0 overflow-hidden rounded-lg border-2 focus-visible:ring-2 focus-visible:outline-none',
                item.key === active.key ? 'border-primary' : 'border-transparent opacity-80'
              )}
            >
              <PrivateFileImage
                src={item.thumbUrl}
                alt=""
                className="size-full object-cover"
                loading="lazy"
              />
            </button>
          ))}
        <ProjectCoverImageEditor project={project} mode="album" />
        {!hasAlbum && <p className="text-muted-foreground text-sm">Past covers are saved here.</p>}
      </div>
    </div>
  );
}
