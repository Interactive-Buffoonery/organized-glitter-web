import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { showUserReportDialog } from '@/components/FeedbackDialogStore';
import { getContactEmail, getSupportMailto } from '@/lib/contactConfig';

// Bump to show the dialog again after the next release; update CHANGES to match.
export const WHATS_NEW_RELEASE = '2026-11';

const CHANGES = [
  'Diamond painting kits and coloring books are together in Library. You can switch between them or turn off a tracker in Settings.',
  'Kits, books, and coloring pages now show your photos first. Log progress on a kit or coloring page, then open Notes to see your updates and photos together.',
  'For mystery coloring, use Colors on a page to match each symbol to a marker code. You can also save codes you tried and notes.',
];

const ALLOWED_PATHS = new Set(['/overview', '/dashboard']);
const seenKey = (userId: string) => `organized-glitter:whats-new:${userId}`;

function hasSeen(userId: string) {
  try {
    return localStorage.getItem(seenKey(userId)) === WHATS_NEW_RELEASE;
  } catch {
    return false;
  }
}

function markSeen(userId: string) {
  try {
    localStorage.setItem(seenKey(userId), WHATS_NEW_RELEASE);
  } catch {
    // ponytail: without storage it shows again next visit; acceptable for a release note.
  }
}

/** Shows a one-time release note with support contact options on the home pages. */
export function WhatsNewGate() {
  const { user, isAuthenticated, initialCheckComplete } = useAuth();
  const { pathname } = useLocation();

  // Automated browsers skip the note so seeded sessions are not blocked by it.
  if (
    navigator.webdriver ||
    !initialCheckComplete ||
    !isAuthenticated ||
    !user?.id ||
    !ALLOWED_PATHS.has(pathname)
  ) {
    return null;
  }

  return (
    <ReleaseNote
      key={user.id}
      userId={user.id}
      welcoming={user.coloring_walkthrough_seen !== true}
    />
  );
}

function ReleaseNote({ userId, welcoming }: { userId: string; welcoming: boolean }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [dismissed, setDismissed] = useState(() => welcoming || hasSeen(userId));

  // Welcome covers this release even if the user closes it with Escape.
  useEffect(() => {
    if (welcoming) markSeen(userId);
  }, [userId, welcoming]);

  if (welcoming || dismissed) return null;

  const close = () => {
    markSeen(userId);
    setDismissed(true);
  };

  const contactEmail = getContactEmail();
  const mailto = getSupportMailto('Organized Glitter help');

  return (
    <Dialog open onOpenChange={isOpen => !isOpen && close()}>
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
          className="pt-6 pr-16 pb-3 pl-4 text-xl leading-tight outline-none sm:pl-6"
        >
          What's new
        </DialogTitle>
        <div className="min-w-0 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6 sm:pb-6">
          <DialogDescription>
            Hello all! I've made some changes to Organized Glitter:
          </DialogDescription>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {CHANGES.map(change => (
              <li key={change}>{change}</li>
            ))}
          </ul>
          <p className="text-muted-foreground text-sm wrap-anywhere">
            Questions, or something isn't working right? Please send me feedback
            {contactEmail && mailto ? (
              <>
                {' '}
                or email me at{' '}
                <a className="text-primary underline underline-offset-2" href={mailto}>
                  {contactEmail}
                </a>
              </>
            ) : null}
            . Thank you so much!
          </p>
        </div>
        <DialogFooter className="border-border/70 flex-row flex-wrap justify-end gap-2 border-t px-4 py-3 sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="glass"
            onClick={() => {
              close();
              showUserReportDialog();
            }}
          >
            Send feedback
          </Button>
          <Button type="button" onClick={close}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
