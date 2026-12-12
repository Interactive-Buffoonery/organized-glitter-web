import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
export const WHATS_NEW_RELEASE = '2026-12-palettes';

const CHANGES = [
  {
    title: 'Library',
    text: "I've redesigned the Library to make it easier to browse, search, and filter your diamond paintings and coloring books.",
  },
  {
    title: 'Notes',
    text: 'I completely redid the Notes page. You can search your notes, jump to a month, filter by project, or browse your photos in a grid.',
  },
  {
    title: 'Project pages',
    text: "I've redesigned the kit, book, and coloring page layouts to make them easier to use. Please feel free to send in feedback!",
  },
  {
    title: 'Cover photos',
    text: "Keep previous cover photos in your kit's album and switch between them whenever you like.",
  },
  {
    title: 'Colors',
    text: "Track the colors you're using for a page, match mystery coloring symbols to marker codes, save colors you've tried, and upload photos of your color keys and swatches.",
  },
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
  const navigate = useNavigate();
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
            Four new color palettes are available. Keep Berry Cream or try a new look in Settings.
          </DialogDescription>
          <Button
            type="button"
            variant="link"
            className="px-0"
            onClick={() => {
              close();
              void navigate('/profile');
            }}
          >
            Explore color palettes
          </Button>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {CHANGES.map(({ title, text }) => (
              <li key={title}>
                <strong>{title}</strong>: {text}
              </li>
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
