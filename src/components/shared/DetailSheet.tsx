import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useKeyboardSafeViewportStyle } from '@/hooks/useKeyboardSafeViewportStyle';
import { cn } from '@/lib/utils';

export function DetailSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  fill = false,
  onEscapeKeyDown,
  dismissible = true,
  onCloseAutoFocus,
  gallery = false,
  wide = false,
  trigger,
  showCloseButton = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: string;
  children: ReactNode;
  fill?: boolean;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  dismissible?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
  gallery?: boolean;
  wide?: boolean;
  trigger?: ReactNode;
  showCloseButton?: boolean;
}) {
  // Keep the same surface mounted through rotation and window resizes while editing.
  const [isPhone, setIsPhone] = useState(() => window.innerWidth < 640);
  useEffect(() => {
    if (open) return;
    const update = () => setIsPhone(window.innerWidth < 640);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open]);

  const changeOpen = (next: boolean) => {
    if (next || dismissible) onOpenChange(next);
  };
  const style = useKeyboardSafeViewportStyle(isPhone && open && !gallery);
  const body = gallery ? (
    children
  ) : (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
      {children}
    </div>
  );
  if (isPhone) {
    return (
      <Drawer
        open={open}
        onOpenChange={changeOpen}
        dismissible={dismissible}
        shouldScaleBackground={false}
        repositionInputs={false}
      >
        {trigger}
        <DrawerContent
          className={gallery ? 'h-[70dvh]' : 'mt-0'}
          style={gallery ? undefined : { ...style, height: fill ? style.height : 'auto' }}
          onEscapeKeyDown={onEscapeKeyDown}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription className="sr-only">{description}</DrawerDescription>
            {showCloseButton && (
              <Button
                type="button"
                variant="ghost"
                size="icon-touch"
                aria-label="Close"
                disabled={!dismissible}
                onClick={() => changeOpen(false)}
              >
                <X />
              </Button>
            )}
          </div>
          {body}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Sheet open={open} onOpenChange={changeOpen}>
      {trigger}
      <SheetContent
        showCloseButton={showCloseButton}
        side="right"
        className={cn(
          'flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg [&>button:last-child]:size-11',
          (gallery || wide) && 'sm:max-w-3xl'
        )}
        onEscapeKeyDown={onEscapeKeyDown}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetTitle className="shrink-0 pt-6 pr-16 pb-4 pl-6">{title}</SheetTitle>
        <SheetDescription className="sr-only">{description}</SheetDescription>
        {body}
      </SheetContent>
    </Sheet>
  );
}
