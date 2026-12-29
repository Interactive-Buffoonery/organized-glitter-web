import { ArrowRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { Progress } from '@/components/ui/progress';
import { useIsMobile } from '@/hooks/use-mobile';
import type { RandomizerTarget } from '@/types/randomizer';

const labels = {
  diamond_project: ['Preview project', 'Project preview', 'Open full project'],
  coloring_page: ['Preview page', 'Page preview', 'Open full page'],
  coloring_book: ['Preview book', 'Book preview', 'Open full book'],
};

export function RandomizerPreview({ target }: { target: RandomizerTarget }) {
  const mobile = useIsMobile();
  const [label, title, openLabel] = labels[target.targetType];
  const trigger = (
    <Button type="button" className="flex-1 px-2 sm:flex-none sm:px-4">
      {label}
    </Button>
  );
  const specs = [
    target.width && target.height ? `${target.width} × ${target.height} cm` : null,
    target.drillShape === 'round'
      ? 'Round drills'
      : target.drillShape === 'square'
        ? 'Square drills'
        : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const details = (
    <>
      {target.imageUrl && (
        <PrivateFileImage
          src={target.imageUrl}
          alt={target.title}
          className="mx-auto max-h-[min(40dvh,22rem)] w-full rounded-lg object-contain"
        />
      )}
      <div className="min-w-0 break-words">
        <h3 className="text-xl font-bold">{target.title}</h3>
        {target.subtitle && <p className="text-muted-foreground">{target.subtitle}</p>}
        {specs && <p className="text-muted-foreground text-sm">{specs}</p>}
      </div>
      <div className="space-y-2 text-sm font-semibold">
        <div className="flex items-center gap-2">
          {target.statusDotClassName && (
            <span className={`size-2.5 rounded-full ${target.statusDotClassName}`} />
          )}
          {target.statusLabel}
          {target.completionPercentage != null && (
            <span className="ml-auto">{target.completionPercentage}%</span>
          )}
        </div>
        {target.completionPercentage != null && (
          <Progress
            aria-label="Book progress"
            className="h-2"
            value={target.completionPercentage}
          />
        )}
      </div>
      <Button asChild className="w-full lg:w-auto lg:justify-self-end">
        <Link to={target.href}>
          {openLabel}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </Button>
    </>
  );
  if (mobile)
    return (
      <Drawer>
        <DrawerTrigger asChild>{trigger}</DrawerTrigger>
        <DrawerContent aria-describedby={undefined} className="max-h-[90dvh]">
          <div className="flex items-center justify-between px-4 py-2">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerClose asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Close preview">
                <X />
              </Button>
            </DrawerClose>
          </div>
          <div className="space-y-4 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {details}
          </div>
        </DrawerContent>
      </Drawer>
    );
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{title}</DialogTitle>
        {details}
      </DialogContent>
    </Dialog>
  );
}
