import { useRef, useState } from 'react';
import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderWithProviders } from '@/test-utils';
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

it('closes the album and moves focus to the progress note instead of the opener', async () => {
  function Album() {
    const input = useRef<HTMLTextAreaElement>(null);
    const [open, setOpen] = useState(true);
    return (
      <>
        <textarea ref={input} aria-label="Progress note" />
        {open && (
          <ArtworkPhotos
            kind="kit"
            browse
            saved={[]}
            notes={[]}
            addPhoto={null}
            onChoose={async () => false}
            onDelete={async () => false}
            onClose={() => setOpen(false)}
            onLogProgress={() => input.current?.focus()}
          />
        )}
      </>
    );
  }
  const user = userEvent.setup();
  renderWithProviders(<Album />);
  await user.click(screen.getByRole('button', { name: 'Log progress' }));
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Progress note' })).toHaveFocus());
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it.each([
  ['kit', 'Current cover', '/api/files/projects/art/cover.jpg?thumb=960x1200f'],
  ['kit', 'Progress photo, May 17, 2026', '/api/files/notes/entry/note.jpg?thumb=960x1200f'],
  ['kit', 'Saved photo 2', '/api/files/projects/art/saved.jpg'],
  ['page', 'Saved photo 2', '/api/files/projects/art/saved.jpg?thumb=960x1200f'],
] as const)('previews a %s photo, %s, from %s', (kind, label, src) => {
  render(
    <ArtworkPhotos
      kind={kind}
      saved={[
        { filename: 'cover.jpg', url: '/api/files/projects/art/cover.jpg', current: true },
        { filename: 'saved.jpg', url: '/api/files/projects/art/saved.jpg', current: false },
      ]}
      notes={[
        {
          id: 'entry',
          date: '2026-05-17',
          content: '',
          imageFilename: 'note.jpg',
          imageUrl: '/api/files/notes/entry/note.jpg',
        },
      ]}
      onChoose={async () => false}
      onDelete={async () => false}
      onClose={() => {}}
      addPhoto={null}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: label }));
  expect(screen.getByRole('img', { name: label })).toHaveAttribute('src', src);
});
