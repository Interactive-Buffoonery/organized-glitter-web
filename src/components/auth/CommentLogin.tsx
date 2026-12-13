import { useLayoutEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  getAuthToken,
  getCurrentUserId,
  loginWithOAuth2,
  type OAuthProvider,
} from '@/services/auth';
import SocialLogin from './SocialLogin';

export function CommentLogin({ container }: { container: HTMLElement }) {
  const { user, initialCheckComplete } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const account = selected && selected === user?.id ? selected : null;

  useLayoutEffect(() => {
    const form = container.closest('form')!;
    const trigger = form.querySelector<HTMLButtonElement>('[data-load-login]')!;
    trigger.hidden = true;
    const email = form.querySelector<HTMLInputElement>('[name="email"]')!;
    const label = email.closest('label')!;
    const session = container as HTMLElement & { commentToken?: () => string | null };
    email.disabled = label.hidden = Boolean(account);
    if (account) {
      session.commentToken = () => (getCurrentUserId() === account ? getAuthToken() : null);
    }
    return () => {
      delete session.commentToken;
      email.disabled = label.hidden = false;
      trigger.hidden = false;
    };
  }, [account, container]);

  async function signIn(provider: OAuthProvider) {
    setPending(true);
    setError('');
    try {
      const result = await loginWithOAuth2(provider);
      if (result.success && result.user?.id) setSelected(result.user.id);
      else setError('Sign-in didn’t finish. Try again or comment as a guest.');
    } catch {
      setError('Sign-in didn’t finish. Try again or comment as a guest.');
    } finally {
      setPending(false);
    }
  }

  if (!initialCheckComplete) return <p role="status">Checking sign-in…</p>;
  if (account) {
    return (
      <>
        <input type="hidden" name="account" value={account} />
        <p className="notice">WordPress will use your account email privately for moderation.</p>
        <button type="button" className="text-action" onClick={() => setSelected(null)}>
          Comment as a guest
        </button>
      </>
    );
  }
  if (user) {
    return (
      <button type="button" className="text-action" onClick={() => setSelected(user.id)}>
        Use my Organized Glitter account
      </button>
    );
  }
  return (
    <>
      <p className="notice">
        Sign in with your Organized Glitter account or comment as a guest below. If you don’t
        already have an account, signing in on the Updates page for the first time will create one.
      </p>
      <SocialLogin forComments onProviderLogin={signIn} loading={pending} />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
