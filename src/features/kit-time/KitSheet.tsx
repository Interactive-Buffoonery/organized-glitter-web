import { useId, useRef, type ReactNode } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNumberInput } from '@/hooks/useNumberInput';
import { cn } from '@/lib/utils';
import type { Project } from '@/types/project';

export type Kit = Pick<Project, 'id' | 'userId' | 'title' | 'imageUrl' | 'totalMinutes'>;

export function restoreKitControl(button: HTMLButtonElement | null, center = false) {
  requestAnimationFrame(() => {
    if (!button?.isConnected || button.disabled) return;
    button.focus({ preventScroll: true });
    const bounds = button.getBoundingClientRect();
    if (center || bounds.top < 0 || bounds.bottom > window.innerHeight) {
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  });
}

export function KitButton({ variant, className, ...props }: ButtonProps) {
  return (
    <Button
      type="button"
      variant={variant}
      className={cn(
        'h-auto min-h-11 min-w-11 touch-manipulation gap-[7px] rounded-[11px] text-[15px] font-semibold max-[356px]:text-sm',
        variant === 'link' && 'gap-1.5 px-0 text-sm data-has-icon:px-0',
        variant === 'outline' && 'border-border/75 bg-card/75 px-3 shadow-xs',
        className
      )}
      {...props}
    />
  );
}

export function KitSheet({
  title,
  kit,
  children,
  footer,
  onBack,
  close,
  cancel,
  pending = false,
}: {
  title: string;
  kit: Kit;
  children: ReactNode;
  footer?: ReactNode;
  onBack?: () => void;
  close: () => void;
  cancel?: () => void;
  pending?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !pending) (cancel ?? close)();
      }}
    >
      <DialogContent
        key={title}
        showCloseButton={false}
        onOpenAutoFocus={event => {
          event.preventDefault();
          heading.current?.focus();
        }}
        overlayClassName="bg-black/45 backdrop-blur-[5px]"
        className="bg-card border-border/75 top-auto bottom-0 left-0 flex max-h-[calc(100dvh-10px-env(safe-area-inset-top))] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden overscroll-contain rounded-t-[20px] p-0 text-[15px] leading-[1.35] sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[calc(100dvh-36px)] sm:max-w-[495px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[22px]"
      >
        <header className="border-border/75 flex shrink-0 items-center gap-2.5 border-b px-4 py-[7px] max-[356px]:gap-1.5 max-[356px]:px-3">
          {onBack && (
            <Button
              type="button"
              variant="link"
              size="icon-touch"
              aria-label="Back"
              className="-ml-2"
              disabled={pending}
              onClick={onBack}
            >
              <ChevronLeft className="size-5" aria-hidden />
            </Button>
          )}
          <DialogTitle
            ref={heading}
            tabIndex={-1}
            className="min-w-0 flex-1 text-lg leading-tight font-bold tracking-[-.02em] outline-none sm:text-[19px]"
          >
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">{kit.title}</DialogDescription>
          <Button
            type="button"
            variant="link"
            size="icon-touch"
            aria-label="Close"
            className="-mr-2"
            disabled={pending}
            onClick={close}
          >
            <X className="size-5" aria-hidden />
          </Button>
        </header>
        <div
          className={cn(
            'min-h-0 scroll-py-2 overflow-auto overscroll-contain px-4 pt-3.5 pb-4 max-[356px]:px-3 sm:px-[18px] sm:pt-4 sm:pb-[18px]',
            !footer && 'pb-[max(16px,env(safe-area-inset-bottom))]'
          )}
        >
          {children}
        </div>
        {footer && (
          <footer className="border-border/75 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t px-4 pt-2.5 pb-[max(14px,env(safe-area-inset-bottom))] max-[356px]:gap-1.5 max-[356px]:px-3 sm:py-3">
            {footer}
          </footer>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function KitHero({
  kit,
  children,
  compact,
}: {
  kit: Kit;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {kit.imageUrl && (
        <PrivateFileImage
          src={kit.imageUrl}
          alt=""
          className={cn(
            'h-[54px] w-[47px] shrink-0 rounded-lg object-cover',
            compact && 'max-[365px]:hidden'
          )}
        />
      )}
      <div className="min-w-0">
        <h3 className="mb-[3px] text-base leading-tight font-semibold wrap-anywhere">
          {kit.title}
        </h3>
        <div className="text-muted-foreground text-sm leading-[1.35]">{children}</div>
      </div>
    </div>
  );
}

export const fieldClass =
  'bg-background/55 border-border min-h-11 min-w-0 rounded-[10px] text-base font-normal shadow-none md:text-base';

export function NumberField({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) {
  const id = useId();
  const input = useNumberInput(n => change(n === null ? '' : String(n)));
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id} className="font-semibold">
        {label}
      </Label>
      <Input id={id} className={fieldClass} inputMode="numeric" value={value} {...input} />
    </div>
  );
}
