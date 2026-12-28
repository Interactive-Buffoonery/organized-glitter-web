import type { ReactNode } from 'react';
import { ChevronLeft, Mail } from 'lucide-react';
import { Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { extractAuthRedirectState } from '@/utils/auth/redirects';

import { iphoneSheet } from '@/services/auth/iphoneOAuth';
import { useBodyClass } from '@/hooks/useBodyClass';
import './entry.css';

const inviteOnly = import.meta.env.VITE_APP_VERSION === 'capacitor-dev';
const emailOnly = inviteOnly && !iphoneSheet();

export function EntryShell({
  back,
  children,
  centered = false,
}: {
  back: () => void;
  children: ReactNode;
  centered?: boolean;
}) {
  useBodyClass('has-entry');
  return (
    <main className="entry">
      <button type="button" className="entry-back" aria-label="Back" onClick={back}>
        <ChevronLeft size={28} />
      </button>
      <div className={centered ? 'entry-methods' : 'entry-fields'}>{children}</div>
    </main>
  );
}

export function AccountEntry({
  register,
  children,
  providers,
  error,
  loading,
}: {
  register: boolean;
  children: ReactNode;
  providers: ReactNode;
  error?: string;
  loading: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = extractAuthRedirectState(location.state);
  const step =
    location.state?.entryStep ??
    (register ? 'methods' : state?.sessionExpired ? 'email' : 'welcome');
  useBodyClass('has-entry', step === 'welcome');
  function go(path: string, entryStep: string) {
    navigate(path, { state: { ...state, entryStep }, replace: true });
  }
  if (inviteOnly && register) return <Navigate replace to="/login" state={state} />;
  if (step === 'welcome')
    return (
      <main className="entry entry-welcome">
        <h1 className="sr-only">Organized Glitter</h1>
        <div className="entry-actions">
          {inviteOnly ? (
            <button
              type="button"
              className="entry-primary"
              onClick={() => go('/login', emailOnly ? 'email' : 'methods')}
            >
              Sign in
            </button>
          ) : (
            <>
              <button
                type="button"
                className="entry-primary"
                onClick={() => go('/register', 'methods')}
              >
                Create account
              </button>
              <button type="button" onClick={() => go('/login', 'methods')}>
                Sign in
              </button>
            </>
          )}
        </div>
      </main>
    );
  if (emailOnly || step === 'email')
    return (
      <EntryShell back={() => go(location.pathname, emailOnly ? 'welcome' : 'methods')}>
        <h1>{register ? 'Create account with email' : 'Sign in with email'}</h1>
        {!register && state?.sessionExpired && (
          <p role="status">Your session expired. Sign in again to continue.</p>
        )}
        {children}
      </EntryShell>
    );
  return (
    <EntryShell centered back={() => go('/login', 'welcome')}>
      <div className="entry-brand">
        Organized
        <br />
        Glitter
      </div>
      <h1>{register ? 'Create account' : 'Welcome back'}</h1>
      {providers}
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        className="entry-email"
        disabled={loading}
        onClick={() => go(location.pathname, 'email')}
      >
        <Mail size={21} /> Continue with email
      </button>
      {!inviteOnly && (
        <p>
          {register ? 'Already have an account?' : 'New to Organized Glitter?'}{' '}
          <Link
            replace
            to={register ? '/login' : '/register'}
            state={{ ...state, entryStep: 'methods' }}
          >
            {register ? 'Sign in' : 'Create account'}
          </Link>
        </p>
      )}
    </EntryShell>
  );
}
