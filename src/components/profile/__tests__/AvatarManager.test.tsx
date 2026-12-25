import { useState } from 'react';
import imageCompression from 'browser-image-compression';
import { afterEach, vi } from 'vitest';
import { act, expect, it, renderWithProviders, screen, userEvent } from '@/test-utils';
import { AvatarManager } from '../AvatarManager';

// Hold the third-party compressor until the user has closed the dialog.
vi.mock('browser-image-compression', () => ({ default: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
});

it('discards a photo that finishes processing after Cancel', async () => {
  // jsdom has no blob URL implementation for the crop preview.
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL() {
        return 'blob:preview';
      }
      static revokeObjectURL() {}
    }
  );
  const pending = Promise.withResolvers<File>();
  vi.mocked(imageCompression).mockReturnValueOnce(pending.promise);
  const user = userEvent.setup();
  function Manager() {
    const [open, setOpen] = useState(true);
    return (
      <AvatarManager isOpen={open} onClose={() => setOpen(false)} onAvatarUpdate={async () => {}} />
    );
  }
  renderWithProviders(<Manager />);
  const file = new File([new Uint8Array(200)], 'photo.jpg', { type: 'image/jpeg' });
  await user.upload(screen.getByDisplayValue(''), file);
  expect(imageCompression).toHaveBeenCalledWith(file, expect.any(Object));
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await act(async () => pending.resolve(file));
  expect(screen.queryByRole('dialog', { name: 'Crop your photo' })).toBeNull();
});
