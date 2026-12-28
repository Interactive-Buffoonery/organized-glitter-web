import { Route, Routes } from 'react-router-dom';
import { getTokenPayload } from 'pocketbase';
import { AuthProvider } from '@/contexts/AuthContext';
import { getCurrentUserId, logout } from '@/services/auth';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
  vi,
} from '@/test-utils';
import VerifyEmail from '../VerifyEmail';

// The ~ puts a - in the encoded token, as some real addresses do.
const EMAIL = 'my~crafts@example.test';
const PASSWORD = 'sparkle-canvas-7';

const jwt = (claims: object) => {
  const payload = btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_');
  return `header.${payload.replace(/=+$/, '')}.signature`;
};
const linkFor = (email: string) => jwt({ id: 'user-1', email, exp: 4102444800 });

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

let verified: string[];
let linkAccepted: boolean;

// Network boundary: answers the way PocketBase 0.43.3 does. Addresses are case-sensitive.
async function pocketBase(url: string | URL | Request, init?: RequestInit) {
  const path = new URL(String(url)).pathname;
  const body = init?.body ? JSON.parse(String(init.body)) : {};

  if (path.endsWith('/auth-with-password')) {
    if (body.identity !== EMAIL || body.password !== PASSWORD) {
      return json(400, { status: 400, message: 'Failed to authenticate.', data: {} });
    }
    if (!verified.includes(EMAIL)) {
      return json(403, {
        status: 403,
        message: "The request doesn't satisfy the collection requirements to authenticate.",
        data: {},
      });
    }
    const record = { id: 'user-1', collectionName: 'users', email: EMAIL, verified: true };
    return json(200, { token: jwt({ id: 'user-1', exp: 4102444800, type: 'auth' }), record });
  }

  if (path.endsWith('/confirm-verification')) {
    if (!linkAccepted) {
      return json(400, {
        status: 400,
        message: 'An error occurred while validating the submitted data.',
        data: { token: { code: 'validation_invalid_token', message: 'Invalid or expired token.' } },
      });
    }
    verified.push(getTokenPayload(body.token.replace(/-/g, '+')).email);
    return new Response(null, { status: 204 });
  }

  return json(200, {});
}

// jsdom has no IndexedDB. An empty store means no account deletion is pending.
const emptyIndexedDb = {
  open() {
    const request = {
      result: {
        close() {},
        transaction() {
          const tx = {
            oncomplete: () => {},
            objectStore: () => ({
              getAll() {
                const read = { result: [], onsuccess: () => {} };
                queueMicrotask(() => {
                  read.onsuccess();
                  tx.oncomplete();
                });
                return read;
              },
            }),
          };
          return tx;
        },
      },
      onsuccess: () => {},
    };
    queueMicrotask(() => request.onsuccess());
    return request;
  },
};

async function openLinkAndSubmit(password: string, email = EMAIL) {
  const user = userEvent.setup();
  renderWithProviders(
    <AuthProvider>
      <Routes>
        <Route path="/auth/verify-email/:token" element={<VerifyEmail />} />
        <Route path="/overview" element={<p>Overview page</p>} />
      </Routes>
    </AuthProvider>,
    { initialRoute: `/auth/verify-email/${linkFor(email)}` }
  );
  await user.type(await screen.findByLabelText(/password/i), password);
  await user.click(screen.getByRole('button', { name: 'Verify and sign in' }));
}

describe('VerifyEmail', () => {
  beforeEach(() => {
    verified = [];
    linkAccepted = true;
    vi.stubGlobal('fetch', vi.fn(pocketBase));
    vi.stubGlobal('indexedDB', emptyIndexedDb);
  });

  afterEach(() => {
    logout();
    vi.unstubAllGlobals();
  });

  it('leaves the account unverified when the password is wrong', async () => {
    await openLinkAndSubmit('not-the-password');

    expect(await screen.findByRole('alert')).toHaveTextContent(/password you entered is incorrect/);
    expect(verified).toEqual([]);
    expect(getCurrentUserId()).toBeNull();
  });

  it('verifies the account and signs in when the password is right', async () => {
    await openLinkAndSubmit(PASSWORD);

    expect(await screen.findByText('Overview page')).toBeInTheDocument();
    expect(verified).toEqual([EMAIL]);
    expect(getCurrentUserId()).toBe('user-1');
  });

  it('treats a link for an address with different capitals as invalid', async () => {
    await openLinkAndSubmit(PASSWORD, 'My~Crafts@example.test');

    expect(await screen.findByRole('alert')).toHaveTextContent(/link has expired or is invalid/);
    expect(verified).toEqual([]);
  });

  it('offers a new email when the link is no longer accepted', async () => {
    linkAccepted = false;
    await openLinkAndSubmit(PASSWORD);

    expect(
      await screen.findByRole('link', { name: 'Request new verification email' })
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
  });
});
