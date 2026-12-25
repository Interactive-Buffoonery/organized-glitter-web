import type { ComponentProps } from 'react';
import { useState } from 'react';
import { expect, it, renderWithProviders, screen, userEvent } from '@/test-utils';
import { AuthContext } from '@/contexts/AuthContext';
import ColoringBookEditDrawer from '../ColoringBookEditDrawer';

const auth = { user: null, initialCheckComplete: true, isLoading: false } as ComponentProps<
  typeof AuthContext.Provider
>['value'];

it('lets Cancel close an unavailable book', async () => {
  function Editor() {
    const [open, setOpen] = useState(true);
    return open ? (
      <ColoringBookEditDrawer bookId={undefined} isOpen onOpenChange={setOpen} />
    ) : null;
  }
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider value={auth}>
      <Editor />
    </AuthContext.Provider>
  );
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
