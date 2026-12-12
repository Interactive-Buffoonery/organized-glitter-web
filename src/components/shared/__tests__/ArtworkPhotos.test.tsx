import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ArtworkPhotos } from '../ArtworkPhotos';

it('requires a fresh preview when the attachment changes on a selected progress entry', () => {
  const note = { id: 'entry', date: '2026-05-17', content: 'Blue sky' };
  const photos = (filename: string) => (
    <ArtworkPhotos
      kind="page"
      saved={[{ filename: 'old.jpg', url: '/old.jpg', current: true }]}
      notes={[{ ...note, imageFilename: filename, imageUrl: '/' + filename }]}
      onChoose={async () => {
        throw new Error('Preview must not submit a photo');
      }}
      onDelete={async () => {
        throw new Error('Preview must not delete a photo');
      }}
      onClose={() => {
        throw new Error('Preview must keep the chooser open');
      }}
      addPhoto={null}
    />
  );
  const view = render(photos('first.jpg'));
  fireEvent.click(screen.getByRole('button', { name: /Progress photo.*May 17, 2026/ }));
  expect(screen.getByRole('button', { name: 'Set as main photo' })).toBeVisible();
  view.rerender(photos('replacement.jpg'));
  expect(screen.queryByRole('button', { name: 'Set as main photo' })).toBeNull();
  expect(screen.getByRole('img', { name: 'Current main photo' })).toBeVisible();
});

it('returns keyboard focus to the gallery opener on Escape', async () => {
  function Gallery() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Photos
        </button>
        {open && (
          <ArtworkPhotos
            kind="kit"
            saved={[]}
            notes={[]}
            addPhoto={null}
            onChoose={async () => false}
            onDelete={async () => false}
            onClose={() => setOpen(false)}
          />
        )}
      </>
    );
  }
  const user = userEvent.setup();
  render(<Gallery />);
  const opener = screen.getByRole('button', { name: 'Photos' });
  opener.focus();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('dialog')).toBeVisible();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(opener).toHaveFocus());
});
