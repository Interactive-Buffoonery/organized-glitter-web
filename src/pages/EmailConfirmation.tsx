import { mobile } from '@/preview/mobile';
import { EntryShell } from '@/preview/AccountEntry';
import { notify } from '@/lib/notifications';
import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import MainLayout from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { MailCheck } from 'lucide-react';
import { isAuthenticated, getCurrentUserEmail, requestVerification } from '@/services/auth';

import { useAppReady } from '@/hooks/useAppReady';
import { useNoIndexPage } from '@/hooks/usePageMetadata';
import { extractAuthRedirectState } from '@/utils/auth/redirects';

const getResolvedEmail = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;

  const email = value.trim();
  return email.length > 0 ? email : null;
};

const recoveryMessage =
  'Your account was created, but we couldn’t send the verification email. Please click Resend below to receive a new email and finish signing up.';

function verificationSupportLink(email: string) {
  const subject = encodeURIComponent('Trouble verifying my account');
  const body = encodeURIComponent(`Email I'm using: ${email.trim()}\r\n\r\nMore Info:\r\n`);
  return `mailto:support@organizedglitter.app?subject=${subject}&body=${body}`;
}

const reportResendFailure = (message?: string) => {
  notify({
    kind: 'error',
    title: 'Confirmation email resend failed',
    description: message || 'Failed to resend confirmation email. Please try again later.',
  });
};

const EmailConfirmation = () => {
  useAppReady();

  const [resending, setResending] = useState(false);
  const routeLocation = useLocation();
  const resend = routeLocation.state?.resend;
  const signupRecovery = resend ? getResolvedEmail(routeLocation.state?.email) : null;
  const title = resend ? 'Resend verification email' : 'Check your email';
  useNoIndexPage(title);
  const navigate = useNavigate();
  const authRedirectState = extractAuthRedirectState(routeLocation.state);

  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    const stateEmail = getResolvedEmail(routeLocation.state?.email);
    if (stateEmail) {
      setEmail(stateEmail);
      return;
    }

    if (isAuthenticated()) {
      setEmail(getResolvedEmail(getCurrentUserEmail()));
      return;
    }

    setEmail(null);
  }, [routeLocation.state]);

  const activeLocation = useRef<string | null>(null);
  useEffect(() => {
    activeLocation.current = routeLocation.key;
    return () => {
      activeLocation.current = null;
    };
  }, [routeLocation.key]);

  const handleResendEmail = async () => {
    if (!email) return;

    setResending(true);
    try {
      const result = await requestVerification(email);
      if (activeLocation.current !== routeLocation.key) return;
      if (!result.success) {
        reportResendFailure(result.error);
        return;
      }

      if (signupRecovery) {
        navigate(routeLocation.pathname, {
          replace: true,
          state: { ...routeLocation.state, resend: false },
        });
      }
      notify({
        kind: 'info',
        title: 'Confirmation email resent',
        description: 'Please check your inbox (and spam folder) for the confirmation email.',
      });
    } catch {
      if (activeLocation.current === routeLocation.key) reportResendFailure();
    } finally {
      setResending(false);
    }
  };

  const handleBackToLogin = () => {
    if (authRedirectState) {
      navigate('/login', { state: authRedirectState, replace: true });
      return;
    }

    navigate('/login');
  };

  const displayEmail = email ?? 'your email address';
  const canResendEmail = email !== null;

  const contact = signupRecovery && (
    <Button asChild variant="outline" className="w-full">
      <a href={verificationSupportLink(signupRecovery)}>Contact for help</a>
    </Button>
  );

  if (mobile) {
    const back = () =>
      navigate('/login', {
        replace: true,
        state: { ...extractAuthRedirectState(routeLocation.state), entryStep: 'email' },
      });
    return (
      <EntryShell back={back}>
        <h1>{title}</h1>
        {signupRecovery && <p>{recoveryMessage}</p>}
        {!resend && <p>Follow the link sent to {displayEmail} to verify your account.</p>}
        <form
          onSubmit={e => {
            e.preventDefault();
            void handleResendEmail();
          }}
        >
          {(resend || !routeLocation.state?.email) && (
            <label>
              Email
              <input
                required
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email ?? ''}
                readOnly={resending || Boolean(signupRecovery)}
                onChange={e => setEmail(e.target.value)}
              />
            </label>
          )}
          <button type="submit" disabled={resending}>
            {resending ? 'Sending…' : signupRecovery ? 'Resend' : 'Resend verification email'}
          </button>
        </form>
        {contact && <div className="mt-3">{contact}</div>}
        <button className="entry-return" onClick={back}>
          Back to sign in
        </button>
      </EntryShell>
    );
  }
  return (
    <MainLayout>
      <div className="flex min-h-[80vh] items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-4 text-center">
            <div className="flex justify-center">
              <div className="bg-primary/10 rounded-full p-3">
                <MailCheck className="text-primary size-8" />
              </div>
            </div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>
              {resend ? (
                recoveryMessage
              ) : (
                <>
                  Check <span className="text-foreground font-medium">{displayEmail}</span> for a
                  confirmation link. If it is missing or expired, request a new one below.
                </>
              )}
            </CardDescription>
          </CardHeader>
          {!resend && (
            <CardContent className="text-muted-foreground space-y-4 text-sm">
              <p>Didn't receive the email?</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>Check your spam or junk folder</li>
                <li>Make sure you entered the correct email address</li>
                <li>Wait a few minutes for the email to arrive</li>
              </ul>
              <p className="text-muted-foreground mt-4 text-xs">
                The confirmation email comes from your configured mail sender for this deployment.
              </p>
            </CardContent>
          )}
          <CardFooter className="flex flex-col gap-y-3">
            <Button
              type="button"
              onClick={handleResendEmail}
              disabled={resending || !canResendEmail}
              className="w-full"
            >
              {resending ? 'Sending…' : resend ? 'Resend' : 'Resend confirmation email'}
            </Button>
            {contact}
            <Button
              type="button"
              variant={resend ? 'link' : 'outline'}
              onClick={handleBackToLogin}
              className="w-full"
            >
              {resend ? 'Back to sign in' : 'Back to login'}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </MainLayout>
  );
};

export default EmailConfirmation;
