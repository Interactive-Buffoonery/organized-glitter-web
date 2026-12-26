import { it, expect, screen, vi } from '@/test-utils';
import { handleFatalError } from '../fatalErrorHandler';

it('omits contact support on startup failure without a recipient', () => {
  vi.stubEnv('VITE_CONTACT_EMAIL', '');
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  try {
    handleFatalError(new Error('startup failed'), 'startup');
    expect(screen.queryByRole('button', { name: 'Contact support' })).toBeNull();
  } finally {
    root.remove();
    vi.unstubAllEnvs();
  }
});
