import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { AuthProvider } from '@/contexts/AuthContext';
import { renderWithProviders } from '@/test-utils';
import { DetailProgressFeed } from './DetailProgressFeed';
import type { ProgressNote } from '@/types/project';

const entry: ProgressNote = {
  id: 'caption',
  projectId: 'kit',
  date: '2026-12-12',
  content: 'Finished the border.',
  createdAt: '',
  updatedAt: '',
};

const photo: ProgressNote = {
  ...entry,
  id: 'photo',
  date: '2026-11-30',
  content: 'Painted the first flower.',
  imageUrl: '/synthetic-photo.png',
};

it('labels an invalid entry as undated without announcing a malformed date', () => {
  render(<DetailProgressFeed progressNotes={[{ ...entry, date: '2026-02-31' }]} />);
  const group = screen.getByRole('region', { name: 'Undated' });
  const note = within(group).getByRole('article');
  expect(within(note).getByText('Undated')).toBeVisible();
  expect(within(note).queryByRole('time')).not.toBeInTheDocument();
});

it('sends the selected progress attachment to the parent cover flow', async () => {
  const user = userEvent.setup();
  function Detail() {
    const [selection, setSelection] = useState('');
    return (
      <>
        <DetailProgressFeed
          progressNotes={[entry, photo]}
          choosePhoto={{ label: 'Set as cover', onChoose: setSelection }}
        />
        <output>{selection}</output>
      </>
    );
  }
  render(<Detail />);
  await user.click(screen.getByRole('button', { name: 'Entry actions for November 30, 2026' }));
  await user.click(screen.getByRole('menuitem', { name: 'Set as cover' }));
  expect(screen.getByRole('status')).toHaveTextContent('photo');
});

it('opens formatted progress text for editing without exposing Markdown syntax', async () => {
  const user = userEvent.setup();
  await import('@/components/notes/RichTextEditor');
  renderWithProviders(
    <AuthProvider>
      <DetailProgressFeed
        progressNotes={[{ ...entry, content: 'Finished the **border**.' }]}
        onUpdateProgressNote={async () => {}}
      />
    </AuthProvider>
  );
  await user.click(screen.getByRole('button', { name: /Entry actions for/ }));
  await user.click(screen.getByRole('menuitem', { name: 'Edit progress note' }));
  const editor = await screen.findByRole('textbox', { name: 'Progress note' });
  expect(editor).toHaveTextContent('Finished the border.');
  expect(editor.querySelector('strong')).toHaveTextContent('border');
  await user.click(screen.getByText('Progress note'));
  expect(editor).toHaveFocus();
});

it.each([
  ['Remove photo', 'Remove progress photo?', 'photo removed'],
  ['Delete note', 'Delete progress note?', 'note deleted'],
] as const)('confirms %s for the selected entry', async (action, heading, result) => {
  const user = userEvent.setup();
  function Detail() {
    const [outcome, setOutcome] = useState('unchanged');
    return (
      <>
        <DetailProgressFeed
          progressNotes={[entry, photo]}
          onDeleteProgressNote={async id => setOutcome(`note deleted: ${id}`)}
          onDeleteProgressNoteImage={async id => setOutcome(`photo removed: ${id}`)}
        />
        <output>{outcome}</output>
      </>
    );
  }
  render(<Detail />);
  await user.click(screen.getByRole('button', { name: 'Entry actions for November 30, 2026' }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  expect(screen.getByRole('heading', { name: heading })).toBeVisible();
  expect(screen.getByText('unchanged')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  expect(await screen.findByText(`${result}: photo`)).toBeVisible();
});

it('loads smaller files in the grid and the feed and the original in the opened photo', async () => {
  const user = userEvent.setup();
  const original = '/api/files/progress_notes/photo/flower.jpg';
  render(<DetailProgressFeed progressNotes={[{ ...photo, imageUrl: original }]} />);
  const image = () => screen.getByRole('img', { name: 'Progress photo from November 30, 2026' });

  expect(image()).toHaveAttribute('src', `${original}?thumb=960x1200f`);
  await user.click(screen.getByRole('button', { name: 'Grid' }));
  expect(image()).toHaveAttribute('src', `${original}?thumb=480x600f`);
  await user.click(screen.getByRole('button', { name: /^View larger image/ }));
  expect(within(screen.getByRole('dialog')).getByRole('img')).toHaveAttribute('src', original);
});

it('keeps the loaded preview in the opened photo until the original arrives or fails', async () => {
  const user = userEvent.setup();
  const original = '/api/files/progress_notes/photo/flower.jpg';
  render(<DetailProgressFeed progressNotes={[{ ...photo, imageUrl: original }]} />);
  fireEvent.load(screen.getByRole('img'));
  await user.click(screen.getByRole('button', { name: /^View larger image/ }));

  const dialog = within(screen.getByRole('dialog'));
  const preview = dialog.getByRole('presentation');
  expect(preview).toHaveAttribute('src', `${original}?thumb=960x1200f`);
  expect(dialog.getByRole('img')).toHaveAttribute('src', original);

  fireEvent.error(dialog.getByRole('img'));
  expect(dialog.getByRole('status')).toHaveTextContent('Image failed to load');
  expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(preview).toBeVisible();
});

it('shows the copy already loaded in the grid until the larger photo arrives', async () => {
  const user = userEvent.setup();
  const original = '/api/files/progress_notes/photo/leaf.jpg';
  render(<DetailProgressFeed progressNotes={[{ ...photo, imageUrl: original }]} />);
  await user.click(screen.getByRole('button', { name: 'Grid' }));
  fireEvent.load(screen.getByRole('img'));
  await user.click(screen.getByRole('button', { name: 'Feed' }));

  expect(screen.getByRole('presentation')).toHaveAttribute('src', `${original}?thumb=480x600f`);
  expect(screen.getByRole('img')).toHaveAttribute('src', `${original}?thumb=960x1200f`);

  fireEvent.load(screen.getByRole('img'));
  expect(screen.queryByRole('presentation')).not.toBeInTheDocument();
});
