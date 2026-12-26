import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Dialog } from '@/components/ui/dialog';
import { PhotoViewer } from '../PhotoViewer';

it('never shows the first photo preview for another photo in the album', async () => {
  const user = userEvent.setup();
  render(
    <Dialog open>
      <PhotoViewer
        album={{ urls: ['/cover.jpg', '/older.jpg'], index: 0 }}
        previewUrl="/cover-small.jpg"
        alt="Dragon"
        close={() => {}}
      />
    </Dialog>
  );
  expect(screen.getByRole('presentation')).toHaveAttribute('src', '/cover-small.jpg');

  await user.click(screen.getByRole('button', { name: 'Next photo' }));
  expect(screen.getByRole('img')).toHaveAttribute('src', '/older.jpg');
  expect(screen.queryByRole('presentation')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Previous photo' }));
  fireEvent.load(screen.getByRole('img'));
  expect(screen.getByRole('img')).toHaveAttribute('src', '/cover.jpg');
  expect(screen.queryByRole('presentation')).not.toBeInTheDocument();
});
