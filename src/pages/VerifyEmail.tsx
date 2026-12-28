import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getTokenPayload, isTokenExpired } from 'pocketbase';
import MainLayout from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppReady } from '@/hooks/useAppReady';
import { useNoIndexPage } from '@/hooks/usePageMetadata';
import { notify } from '@/lib/notifications';
import { AnalyticsEvent } from '@/services/analytics-events';
import { captureAccountAnalyticsEvent } from '@/services/analytics-preference';
import { confirmEmailVerification, loginWithPassword } from '@/services/auth';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { getAuthSuccessAnalyticsProperties } from '@/services/auth-analytics';

const VerifyEmail = () => {
  useAppReady();

  // Prevent search engines from indexing auth pages
  useNoIndexPage('Verify email');

  const navigate = useNavigate();
  const { token = '' } = useParams<{ token: string }>();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkRejected, setLinkRejected] = useState(false);

  // PocketBase tokens are base64url, but its SDK only decodes base64.
  const readableToken = token.replace(/-/g, '+').replace(/_/g, '/');
  // The link only confirms the account it was issued for, so sign in to that same account.
  const { email: tokenEmail } = getTokenPayload(readableToken);
  const email = typeof tokenEmail === 'string' ? tokenEmail : '';
  const linkInvalid = linkRejected || !email || isTokenExpired(readableToken);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const session = captureSessionIdentity();
      const sessionChanged = () => {
        if (isCurrentSessionIdentity(session)) return false;
        setError('Your session changed. Please try signing in again.');
        return true;
      };
      let result = await loginWithPassword({ email, password });

      // PocketBase only asks for verification after it has accepted the password.
      if (result.recovery?.type === 'email-verification') {
        // Sign-in lowercases addresses. Only continue when that is still the link's address.
        if (result.recovery.email !== email) {
          setLinkRejected(true);
          return;
        }
        if (sessionChanged()) return;
        const confirmation = await confirmEmailVerification(token);
        if (sessionChanged()) return;
        if (confirmation.reason === 'invalid_token') {
          setLinkRejected(true);
          return;
        }
        result = confirmation.success ? await loginWithPassword({ email, password }) : confirmation;
      }

      if (!result.success) {
        setError(result.error ?? 'Failed to verify email');
        return;
      }

      captureAccountAnalyticsEvent(
        AnalyticsEvent.AUTH_LOGIN_SUCCEEDED,
        getAuthSuccessAnalyticsProperties({
          method: 'password',
          provider: 'email',
          entrypoint: 'login',
        })
      );
      notify({ kind: 'info', title: 'Email verified', description: "You're signed in." });
      navigate('/overview', { replace: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <MainLayout>
      <div className="diamond-pattern flex min-h-[80vh] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6">
          <h1 className="text-center text-3xl font-semibold">Email verification</h1>

          <Card className="glass-card mx-auto w-full max-w-md">
            <CardContent className="pt-6">
              {linkInvalid ? (
                <div className="space-y-4">
                  <p role="alert">
                    Verification link has expired or is invalid.{' '}
                    {email
                      ? 'Please request a new verification email.'
                      : 'Sign in to request a new one.'}
                  </p>
                  <div className="space-y-2">
                    {email && (
                      <Button asChild className="w-full">
                        <Link to="/email-confirmation" state={{ email }}>
                          Request new verification email
                        </Link>
                      </Button>
                    )}
                    <Button asChild className="w-full" variant={email ? 'outline' : 'default'}>
                      <Link to="/login">Back to login</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" autoComplete="username" value={email} readOnly />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Password you signed up with</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={event => setPassword(event.target.value)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? 'verify-email-error' : undefined}
                      required
                    />
                  </div>

                  {error && (
                    <p
                      id="verify-email-error"
                      role="alert"
                      className="bg-destructive/10 text-destructive-text rounded-lg p-3 text-sm"
                    >
                      {error}
                    </p>
                  )}

                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? 'Verifying…' : 'Verify and sign in'}
                  </Button>
                  <p className="text-center text-sm">
                    <Link
                      to="/forgot-password"
                      className="text-link hover:text-link/80 transition-colors duration-200 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </p>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
};

export default VerifyEmail;
