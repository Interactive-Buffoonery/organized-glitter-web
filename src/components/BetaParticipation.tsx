import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { useAppReady } from '@/hooks/useAppReady';
import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  getBetaChoice,
  getAnalyticsPreference,
  setBetaChoice,
  subscribeAnalyticsPreference,
} from '@/services/analytics-preference';

function ReplaySwitch({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="border-border space-y-2 border-t pt-4">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="beta-replay">Allow session replay</Label>
        <Switch
          id="beta-replay"
          checked={checked}
          onCheckedChange={onChange}
          aria-describedby="beta-replay-description"
        />
      </div>
      <p id="beta-replay-description" className="text-muted-foreground text-sm leading-relaxed">
        {children}
      </p>
    </div>
  );
}

function useBetaChoice() {
  return useSyncExternalStore(subscribeAnalyticsPreference, getBetaChoice);
}

export function BetaParticipation({ children }: { children: ReactNode }) {
  const choice = useBetaChoice();
  const [replay, setReplay] = useState(true);
  const { pathname } = useLocation();
  const { ready, accountId } = useSyncExternalStore(
    subscribeAnalyticsPreference,
    getAnalyticsPreference
  );
  // Existing sessions and account creation can bypass the login form.
  const showEntry = !!accountId && !choice && !['/privacy', '/terms'].includes(pathname);
  useAppReady(ready && showEntry);
  if (!ready) return null;
  if (!showEntry) return <>{children}</>;

  return (
    <div className="bg-background text-foreground min-h-dvh">
      <header className="border-border flex items-center gap-2 border-b px-4 py-3">
        <img src="/images/logo.png" alt="" className="size-8 rounded-lg" />
        <span className="font-handwritten text-xl font-bold">Organized Glitter</span>
        <span className="border-primary/40 bg-primary/10 rounded-md border px-2 py-0.5 text-xs font-semibold">
          Beta
        </span>
      </header>
      <main className="mx-auto max-w-lg space-y-5 px-5 py-7 leading-relaxed">
        <h1 className="font-handwritten text-3xl font-bold sm:text-4xl">Before you try the beta</h1>
        <p>
          To help us find bugs, we use PostHog to see which beta features you use, where you click,
          and when something goes wrong.
        </p>
        <p>By continuing, you agree to share this activity on the beta site.</p>
        <ReplaySwitch checked={replay} onChange={setReplay}>
          Turn this off before continuing if you don’t want us to record your session. Replays hide
          what you type in form fields, but they can show your email address, craft titles, notes,
          and photos.
        </ReplaySwitch>
        <details className="space-y-3 text-sm leading-relaxed">
          <summary className="cursor-pointer underline underline-offset-4">
            How we use this information
          </summary>
          <p>
            I use your beta activity to fix bugs before things are deployed to the main site. On the
            beta site, we also link clicks and any Replays to your account in PostHog so I can trace
            problems you report directly to me. Your privacy choices on the main site are separate,
            and your activity on the main site is not tracked as closely.
          </p>
          <p>Thank you again for helping me test Organized Glitter - I really appreciate it!</p>
        </details>
        <div className="flex flex-col gap-3">
          <Button type="button" onClick={() => setBetaChoice(replay ? 'replay' : 'activity')}>
            Continue to beta
          </Button>
          <Button asChild variant="outline">
            <a href="https://organizedglitter.app/">Use the main site</a>
          </Button>
        </div>
      </main>
    </div>
  );
}

export function BetaLoginNotice() {
  const replay = useBetaChoice() !== 'activity';
  return (
    <div className="bg-primary/10 flex gap-2 rounded-xl p-3 text-sm leading-snug">
      <Info aria-hidden className="text-link mt-0.5 size-4 shrink-0" />
      <div>
        Beta collects more data than the main site to help us fix bugs. Session replays may include
        your photos, notes and email.
        <details className="mt-1 space-y-2">
          <summary className="text-link cursor-pointer font-semibold">
            Session replay is {replay ? 'on' : 'off'}
          </summary>
          <ReplaySwitch
            checked={replay}
            onChange={value => setBetaChoice(value ? 'replay' : 'activity')}
          >
            Turning this off stops new recordings in this browser. You can change it later in
            Account settings under Privacy.
          </ReplaySwitch>
          <p>
            PostHog links beta feature use, clicks, errors and any recordings to your account.{' '}
            <a className="text-link underline" href="/privacy">
              Privacy policy
            </a>
          </p>
        </details>
      </div>
    </div>
  );
}

export function BetaPrivacy() {
  const choice = useBetaChoice();
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h3 className="font-semibold">Beta activity</h3>
        <p className="text-muted-foreground text-sm">
          While you use the beta, PostHog tracks which beta features you use, where you click, and
          when errors occur. To stop sharing beta activity, return to the main site.
        </p>
        <a
          className="text-link text-sm underline"
          href="https://organizedglitter.app/"
          onClick={() => setBetaChoice(null)}
        >
          Leave beta and use the main site
        </a>
      </div>
      <ReplaySwitch
        checked={choice === 'replay'}
        onChange={value => setBetaChoice(value ? 'replay' : 'activity')}
      >
        Replays can show your email address, craft titles, notes, and photos. Turning this off stops
        new recordings in this browser.
      </ReplaySwitch>
    </div>
  );
}
