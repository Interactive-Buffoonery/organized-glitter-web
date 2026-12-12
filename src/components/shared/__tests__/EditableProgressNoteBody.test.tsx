import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DetailJournalEntry from '@/components/coloring/detail/page/DetailJournalEntry';
import ProgressNotesList from '@/components/projects/timeline/ProgressNotesList';
import type { ProgressNote } from '@/types/project';

vi.mock('@/components/notes/RichTextEditor.lazy', () => ({
  default: ({
    value,
    onChange,
    disabled,
    ariaLabel,
  }: {
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    ariaLabel?: string;
  }) => (
    <textarea
      aria-label={ariaLabel ?? 'Progress note content'}
      value={value}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
    />
  ),
}));

vi.mock('@/components/projects/ImageGallery', () => ({
  default: ({
    imageUrl,
    alt,
    instagramStyle,
    previewFit,
  }: {
    imageUrl: string;
    alt: string;
    instagramStyle?: boolean;
    previewFit?: string;
  }) => (
    <img
      src={imageUrl}
      alt={alt}
      data-testid="note-image"
      data-instagram-style={String(Boolean(instagramStyle))}
      data-preview-fit={previewFit ?? 'cover'}
    />
  ),
}));

const textNote: ProgressNote = {
  id: 'note-1',
  projectId: 'proj-1',
  content: 'Finished the lower border.',
  date: '2026-10-24',
  createdAt: '2026-10-24T10:00:00.000Z',
  updatedAt: '2026-10-24T10:00:00.000Z',
};

const photoNote: ProgressNote = {
  ...textNote,
  id: 'note-2',
  content: 'Added metallic gold accents.',
  imageUrl: 'https://pb.example/api/files/progress_notes/note-2/photo.jpg',
};

describe('Shared editable journal note controls', () => {
  it('supports inline editing, cancel, save, and delete across ProgressNotesList journal mode', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onDeleteImage = vi.fn().mockResolvedValue(undefined);

    render(
      <ProgressNotesList
        journal
        progressNotes={[textNote, photoNote]}
        onUpdateProgressNote={onUpdate}
        onDeleteProgressNote={onDelete}
        onDeleteProgressNoteImage={onDeleteImage}
      />
    );

    const articles = screen.getAllByRole('article');
    expect(articles).toHaveLength(2);
    expect(articles[0]).toHaveAttribute('data-node-shape', 'diamond');
    expect(articles[0]).toHaveAttribute('data-node-filled', 'false');
    expect(articles[1]).toHaveAttribute('data-node-shape', 'diamond');
    expect(articles[1]).toHaveAttribute('data-node-filled', 'true');

    // Touch targets remain at least 44px (size-11 / h-11)
    const editButtons = screen.getAllByRole('button', { name: 'Edit progress note' });
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete progress note' });
    expect(editButtons[0]).toHaveClass('size-11');
    expect(deleteButtons[0]).toHaveClass('size-11');
    expect(screen.getByRole('button', { name: 'Remove progress note image' })).toHaveClass('h-11');

    // Edit and cancel does not save
    await user.click(editButtons[0]);
    const textbox = screen.getByRole('textbox', {
      name: 'Edit progress note from October 24, 2026',
    });
    expect(textbox).toHaveValue('Finished the lower border.');
    await user.clear(textbox);
    await user.type(textbox, 'Unsaved draft');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByText('Finished the lower border.')).toBeInTheDocument();

    // Edit and save calls onUpdateProgressNote
    await user.click(screen.getAllByRole('button', { name: 'Edit progress note' })[0]);
    const editAgain = screen.getByRole('textbox', {
      name: 'Edit progress note from October 24, 2026',
    });
    await user.clear(editAgain);
    await user.type(editAgain, 'Updated border note.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith('note-1', 'Updated border note.');

    // Remove image confirmation calls onDeleteProgressNoteImage
    await user.click(screen.getByRole('button', { name: 'Remove progress note image' }));
    expect(screen.getByRole('heading', { name: 'Remove image' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onDeleteImage).toHaveBeenCalledWith('note-2');

    // Delete note confirmation adapts wording for picture vs text note
    await user.click(screen.getAllByRole('button', { name: 'Delete progress note' })[1]);
    expect(screen.getByRole('heading', { name: 'Delete progress picture' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith('note-2');
  });

  it('supports inline editing, image removal, and deletion in DetailJournalEntry', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onDeleteImage = vi.fn().mockResolvedValue(undefined);

    render(
      <DetailJournalEntry
        note={photoNote}
        onUpdateNote={onUpdate}
        onDeleteNote={onDelete}
        onDeleteImage={onDeleteImage}
      />
    );

    const article = screen.getByRole('article');
    expect(article).toHaveAttribute('data-node-shape', 'circle');
    expect(article).toHaveAttribute('data-node-filled', 'true');
    expect(screen.getByText('Oct 24')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit progress note' }));
    const textbox = screen.getByRole('textbox', {
      name: 'Edit progress note from October 24, 2026',
    });
    await user.clear(textbox);
    await user.type(textbox, 'Refined shading notes.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith('note-2', 'Refined shading notes.');

    await user.click(screen.getByRole('button', { name: 'Remove progress note image' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onDeleteImage).toHaveBeenCalledWith('note-2');

    await user.click(screen.getByRole('button', { name: 'Delete progress note' }));
    expect(screen.getByRole('heading', { name: 'Delete progress picture' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith('note-2');
  });

  it('keeps the inline editor open when saving fails and adapts delete wording for text-only notes', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockRejectedValue(new Error('Network error'));
    const onDelete = vi.fn().mockResolvedValue(undefined);

    render(<DetailJournalEntry note={textNote} onUpdateNote={onUpdate} onDeleteNote={onDelete} />);

    await user.click(screen.getByRole('button', { name: 'Edit progress note' }));
    const textbox = screen.getByRole('textbox', {
      name: 'Edit progress note from October 24, 2026',
    });
    await user.clear(textbox);
    await user.type(textbox, 'Draft that fails');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onUpdate).toHaveBeenCalledWith('note-1', 'Draft that fails');
    expect(
      screen.getByRole('textbox', { name: 'Edit progress note from October 24, 2026' })
    ).toHaveValue('Draft that fails');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Delete progress note' }));
    expect(screen.getByRole('heading', { name: 'Delete progress note' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith('note-1');
  });
});
