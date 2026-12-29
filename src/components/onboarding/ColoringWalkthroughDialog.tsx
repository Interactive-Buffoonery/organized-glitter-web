import { useRef } from 'react';
import { BookOpen, CheckCircle2, Grid3x3, MinusCircle } from 'lucide-react';
import { usePostHog } from '@posthog/react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { notify } from '@/lib/notifications';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { useSaveVerticalToggles } from '@/hooks/mutations/useSaveVerticalToggles';
import { useMarkColoringWalkthroughSeen } from '@/hooks/mutations/useMarkColoringWalkthroughSeen';
import { AnalyticsEvent } from '@/services/analytics-events';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ColoringWalkthroughDialog({ open, onClose }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const posthog = usePostHog();
  const { user } = useAuth();
  const persisted = useEnabledVerticals(user?.id);
  const save = useSaveVerticalToggles(user?.id);
  const markSeen = useMarkColoringWalkthroughSeen(user?.id);
  const { diamond_painting: diamond, coloring_books: coloring } = save.isPending
    ? save.variables.verticals
    : persisted;
  const busy = persisted.isLoading || save.isPending;

  const handleClose = () => {
    if (user?.id && !markSeen.isPending) markSeen.mutate();
    onClose();
  };

  const persist = async (key: keyof VerticalToggles, next: boolean) => {
    if (!user?.id || busy) return;

    const verticals = { diamond_painting: diamond, coloring_books: coloring, [key]: next };
    if (!verticals.diamond_painting && !verticals.coloring_books) return;

    try {
      await save.mutateAsync({ userId: user.id, verticals });
      posthog.capture(AnalyticsEvent.VERTICAL_PREFERENCES_UPDATED, {
        surface: 'walkthrough',
        diamond_enabled: verticals.diamond_painting,
        coloring_enabled: verticals.coloring_books,
        changed_diamond: key === 'diamond_painting',
        changed_coloring: key === 'coloring_books',
      });
    } catch (error) {
      notify({
        kind: 'error',
        title: 'Could not save preferences',
        description: error instanceof Error ? error.message : 'Please try again in a moment.',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={isOpen => !isOpen && handleClose()}>
      <DialogContent
        layout="keyboard-safe"
        className="grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0"
        onOpenAutoFocus={event => {
          event.preventDefault();
          headingRef.current?.focus();
        }}
      >
        <DialogTitle
          ref={headingRef}
          tabIndex={-1}
          className="pt-5 pr-16 pb-2 pl-4 text-xl leading-tight text-balance outline-none sm:pt-6 sm:pl-6 sm:text-2xl"
        >
          Welcome to Organized Glitter!
        </DialogTitle>
        <div className="min-w-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-4 sm:px-6 sm:pb-6">
          <DialogDescription className="text-foreground text-[15px] leading-snug text-pretty">
            Keep your diamond painting kits and coloring books together in your Library. Add
            progress notes and photos to your kits and coloring pages, and find them all in Notes.
          </DialogDescription>
          <fieldset className="mt-5 min-w-0">
            <legend className="font-semibold">What do you want to track?</legend>
            <ToggleRow
              icon={<Grid3x3 className="size-[18px]" aria-hidden="true" />}
              title="Diamond paintings"
              checked={diamond}
              onChange={next => void persist('diamond_painting', next)}
              disabled={busy || !coloring}
            />
            <ToggleRow
              icon={<BookOpen className="size-[18px]" aria-hidden="true" />}
              title="Coloring books"
              checked={coloring}
              onChange={next => void persist('coloring_books', next)}
              disabled={busy || !diamond}
            />
          </fieldset>
          <p className="text-muted-foreground mt-2 text-sm">
            You can change this anytime in Settings.
          </p>
        </div>
        <footer className="border-border/70 flex justify-end border-t px-4 py-3 sm:px-6 sm:py-4">
          <Button
            type="button"
            className="min-h-11 w-full sm:w-auto"
            disabled={busy}
            onClick={handleClose}
          >
            Get started
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

interface ToggleRowProps {
  icon: React.ReactNode;
  title: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled: boolean;
}

function ToggleRow({ icon, title, checked, onChange, disabled }: ToggleRowProps) {
  return (
    <label
      className={cn(
        'border-border/70 flex items-center gap-3 py-3 last:border-t',
        !disabled && 'cursor-pointer'
      )}
    >
      <span className="bg-primary/10 text-primary inline-grid size-8 flex-none place-items-center rounded-lg">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold">
        {title}
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-[11px] font-semibold',
            checked
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
              : 'bg-muted text-muted-foreground'
          )}
        >
          {checked ? <CheckCircle2 className="size-3" /> : <MinusCircle className="size-3" />}
          {checked ? 'Enabled' : 'Disabled'}
        </span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={title} />
    </label>
  );
}
