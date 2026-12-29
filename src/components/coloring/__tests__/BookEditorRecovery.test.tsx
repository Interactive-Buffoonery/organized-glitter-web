import type { ComponentProps } from 'react';
import { useState } from 'react';
import { expect, it, renderWithProviders, screen, userEvent } from '@/test-utils';
import { AuthContext } from '@/contexts/AuthContext';
import { captureSessionDrafts, clearSessionDrafts } from '@/services/auth/sessionRecovery';
import ColoringBookEditDrawer from '../ColoringBookEditDrawer';
import { ColoringBookForm } from '../ColoringBookForm';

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

it('keeps a removed cover hidden when the editor resumes a session', async () => {
  const user = userEvent.setup();
  const editor = (
    <AuthContext.Provider value={auth}>
      <ColoringBookForm
        accountId="owner"
        sessionDraftKey="book"
        coverUrl="https://example.test/cover.jpg"
        publishers={[]}
        illustrators={[]}
        submitLabel="Save"
        onCancel={() => {}}
        onSubmit={async () => true}
        onCreatePublisher={async name => ({ id: 'publisher', name })}
        onCreateIllustrator={async name => ({ id: 'illustrator', name })}
      />
    </AuthContext.Provider>
  );
  const first = renderWithProviders(editor);
  await user.click(screen.getByRole('button', { name: 'Remove cover image' }));
  captureSessionDrafts('owner', 'expired');
  first.unmount();
  renderWithProviders(editor);
  clearSessionDrafts();
  expect(screen.getByText('choose a file')).toBeVisible();
});
