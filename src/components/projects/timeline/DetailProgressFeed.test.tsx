import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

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
