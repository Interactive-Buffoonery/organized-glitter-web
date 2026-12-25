import { it, expect, renderWithProviders, screen, vi } from '@/test-utils';
import { IncompatibleImageDialog } from '../IncompatibleImageDialog';

it('omits the image report action without a recipient', () => {
  vi.stubEnv('VITE_CONTACT_EMAIL', '');
  try {
    renderWithProviders(
      <IncompatibleImageDialog
        open
        onOpenChange={() => {}}
        details={{
          fileName: 'kit.heic',
          fileType: 'image/heic',
          fileSize: 100,
          serverMessage: 'Unsupported',
        }}
      />
    );
    expect(screen.queryByRole('button', { name: 'Email the error' })).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
