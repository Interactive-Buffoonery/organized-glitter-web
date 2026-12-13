import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUserProfileQuery } from '@/hooks/queries/useUserProfileQuery';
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
import { PALETTES } from '@/lib/theme';
import { PREVIOUS_RELEASE, WHATS_NEW_RELEASE } from '@/lib/announcements';
import { UsersService } from '@/services/pocketbase/users.service';

const CHANGES = [
  {
    title: 'Library',
    text: "I've redesigned the Library to make it easier to browse, search, and filter your diamond paintings and coloring books.",
  },
  {
    title: 'Notes',
    text: 'Search your notes, jump to a month, filter by project, or browse your photos in a grid.',
  },
  {
    title: 'Project pages',
    text: "I've redesigned the kit, book, and coloring page layouts to make them easier to use.",
  },
  {
    title: 'Cover photos',
    text: "Keep previous cover photos in your kit's album and switch between them whenever you like.",
  },
  {
    title: 'Colors',
    text: "Track the colors you're using, match mystery coloring symbols to marker codes, and upload photos of your color keys and swatches.",
  },
];

const ALLOWED_PATHS = new Set(['/overview', '/dashboard']);
const seenKey = (userId: string) => `organized-glitter:whats-new:${userId}`;

function localRelease(userId: string) {
  try {
    return localStorage.getItem(seenKey(userId));
  } catch {
    return null;
  }
}

function cacheRelease(userId: string) {
  try {
    localStorage.setItem(seenKey(userId), WHATS_NEW_RELEASE);
  } catch {
    // The account can still remember the dismissal when browser storage is blocked.
  }
}

function saveRelease(userId: string) {
  void UsersService.markAnnouncementSeen(userId, WHATS_NEW_RELEASE).catch(() => {
    // Retry from the browser cache on the next visit.
  });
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
      accountRelease={user.last_seen_announcement}
      accountSupportsPalettes={
        typeof user.web_theme_palette === 'string' &&
        typeof user.last_seen_announcement === 'string'
      }
      welcoming={user.coloring_walkthrough_seen !== true}
    />
  );
}

function ReleaseNote({
  userId,
  welcoming,
  accountRelease,
  accountSupportsPalettes,
}: {
  userId: string;
  welcoming: boolean;
  accountRelease?: string;
  accountSupportsPalettes: boolean;
}) {
  const navigate = useNavigate();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [cached] = useState(() => localRelease(userId));
  const [dismissed, setDismissed] = useState(welcoming);
  const { data: profile, isLoading } = useUserProfileQuery(userId);
  const supported = profile
    ? profile.palette !== undefined && profile.lastSeenAnnouncement !== undefined
    : accountSupportsPalettes;
  const alreadySeen =
    accountRelease === WHATS_NEW_RELEASE || profile?.lastSeenAnnouncement === WHATS_NEW_RELEASE;

  useEffect(() => {
    if (welcoming || alreadySeen) cacheRelease(userId);
    else if (supported && !isLoading && cached === WHATS_NEW_RELEASE) saveRelease(userId);
  }, [userId, welcoming, alreadySeen, cached, supported, isLoading]);

  if (
    !supported ||
    isLoading ||
    welcoming ||
    dismissed ||
    alreadySeen ||
    cached === WHATS_NEW_RELEASE
  )
    return null;

  const themesOnly =
    profile?.lastSeenAnnouncement === PREVIOUS_RELEASE ||
    accountRelease === PREVIOUS_RELEASE ||
    cached === PREVIOUS_RELEASE;
  const close = () => {
    cacheRelease(userId);
    setDismissed(true);
    saveRelease(userId);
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
          {themesOnly ? 'A little more color!' : "What's new"}
        </DialogTitle>
        <div className="min-w-0 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6 sm:pb-6">
          {themesOnly ? (
            <>
              <DialogDescription className="text-foreground">
                I was inspired by{' '}
                <a
                  className="text-link underline underline-offset-2"
                  href="https://pagebound.co/"
                  target="_blank"
                  rel="noreferrer"
                >
                  my favorite book tracker
                </a>{' '}
                and decided to bring a bit more color to Organized Glitter. You can now choose from
                four new themes, each with its own light and dark mode:
              </DialogDescription>
              <ul className="space-y-2 text-sm">
                {PALETTES.filter(({ value }) => value !== 'berry-cream').map(({ value, label }) => (
                  <li key={value} className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      data-sample={value}
                      className="palette-sample h-6 w-10 rounded-md"
                    />
                    <strong>{label}</strong>
                  </li>
                ))}
              </ul>
              <p className="text-sm">
                If you love the current look and don't want to change, that's fine too! Berry Cream
                is still here, and nothing will change unless you choose a new theme.
              </p>
              <p className="text-sm">
                You can switch things up anytime in{' '}
                <Link
                  className="text-link underline underline-offset-2"
                  to="/profile"
                  onClick={close}
                >
                  Settings
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <DialogDescription className="text-foreground">
                Hello all! I've been making some big changes to Organized Glitter, and I'm excited
                to share them with you!
              </DialogDescription>
              <ul className="list-disc space-y-2 pl-5 text-sm">
                <li>
                  <strong>New themes!</strong> Give Organized Glitter a little more color with four
                  new themes, each available in light and dark mode.{' '}
                  <em>Love the current look? That's also totally fine, you can keep it!</em>
                </li>
                {CHANGES.map(({ title, text }) => (
                  <li key={title}>
                    <strong>{title}.</strong> {text}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground text-sm wrap-anywhere">
                As always, I'd love to hear what you think. Thank you so much for using Organized
                Glitter!
                {contactEmail && mailto ? (
                  <>
                    {' '}
                    Email me at{' '}
                    <a className="text-link underline underline-offset-2" href={mailto}>
                      {contactEmail}
                    </a>
                    .
                  </>
                ) : null}
              </p>
            </>
          )}
        </div>
        <DialogFooter className="border-border/70 flex-row flex-wrap justify-end gap-2 border-t px-4 py-3 sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="glass"
            onClick={() => {
              close();
              void navigate('/profile');
            }}
          >
            Explore themes
          </Button>
          {!themesOnly && (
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
          )}
          <Button type="button" onClick={close}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
