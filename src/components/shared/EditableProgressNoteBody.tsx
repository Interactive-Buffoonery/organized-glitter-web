import { useAutomaticReloadBlocker } from '@/utils/pwa/automaticReload';
import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import MarkdownContent from '@/components/notes/MarkdownContent';
import RichTextEditor from '@/components/notes/RichTextEditor.lazy';
import ImageGallery from '@/components/projects/ImageGallery';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { buttonVariants, textLinkActionClass } from '@/components/ui/variants';
import { cn } from '@/lib/utils';
import { photoPreviewUrl } from '@/services/pocketbase/coloringThumbnails';
import type { MarkdownString } from '@/types/markdown';
import type { ProgressNote } from '@/types/project';
import { createLogger } from '@/utils/logger';

const logger = createLogger('EditableProgressNoteBody');

export interface EditableProgressNoteBodyProps {
  note: ProgressNote;
  formattedDate: string;
  onUpdateNote?: (noteId: string, content: MarkdownString) => Promise<void>;
  onDeleteNote?: (noteId: string) => Promise<void>;
  onDeleteImage?: (noteId: string) => Promise<void>;
  disabled?: boolean;
  contentLayoutClassName?: string;
  imageContainerClassName?: string;
  textClassName?: string;
  instagramStyle?: boolean;
  previewFit?: 'cover' | 'contain';
  actionButtonSize?: 'touch' | 'compact';
}

export function EditableProgressNoteBody({
  note,
  formattedDate,
  onUpdateNote,
  onDeleteNote,
  onDeleteImage,
  disabled = false,
  contentLayoutClassName,
  imageContainerClassName,
  textClassName,
  instagramStyle = false,
  previewFit = 'cover',
  actionButtonSize = 'touch',
}: EditableProgressNoteBodyProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editableContent, setEditableContent] = useState(note.content);
  const [isSaving, setIsSaving] = useState(false);

  useAutomaticReloadBlocker(isEditing || isSaving);
  const imageUrl = note.imageUrl;

  const handleEdit = () => {
    setEditableContent(note.content);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditableContent(note.content);
  };

  const handleSave = async () => {
    if (!onUpdateNote) return;
    setIsSaving(true);
    try {
      await onUpdateNote(note.id, editableContent);
      setIsEditing(false);
    } catch (error) {
      logger.error('Failed to update note:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDeleteNote) return;
    await onDeleteNote(note.id);
  };

  const handleDeleteImage = async () => {
    if (!onDeleteImage) return;
    await onDeleteImage(note.id);
  };

  const actionSizeClass =
    actionButtonSize === 'touch' ? 'size-11' : 'size-7 pointer-coarse:size-11';

  const editorBody = isEditing ? (
    <div className="space-y-3">
      <RichTextEditor
        value={editableContent}
        onChange={setEditableContent}
        disabled={disabled || isSaving}
        placeholder="Add a caption for your progress picture..."
        ariaLabel={`Edit progress note from ${formattedDate}`}
      />
      <div className="flex justify-end gap-5">
        <button
          type="button"
          onClick={handleCancel}
          disabled={disabled || isSaving}
          className={textLinkActionClass}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={disabled || isSaving}
          className={textLinkActionClass}
        >
          {isSaving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  ) : (
    <MarkdownContent content={note.content} />
  );

  const imageBlock = imageUrl ? (
    <div
      className={cn(
        'group/image relative mb-3.5 overflow-hidden rounded-xl',
        imageContainerClassName
      )}
    >
      <ImageGallery
        imageUrl={imageUrl}
        previewUrl={photoPreviewUrl(imageUrl)}
        alt={`Progress update from ${formattedDate}`}
        instagramStyle={instagramStyle}
        previewFit={previewFit}
        size="large"
      />
      {onDeleteImage ? (
        <div className="absolute top-2 right-2 opacity-0 transition-opacity group-focus-within/image:opacity-100 group-hover/image:opacity-100">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="glass-destructive"
                size="touch"
                disabled={disabled}
                aria-label="Remove progress note image"
              >
                <Trash2 className="mr-1 size-4" /> Remove image
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove image</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to remove this image? This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDeleteImage}
                  disabled={disabled}
                  className={buttonVariants({ variant: 'glass-destructive' })}
                >
                  Remove
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}
    </div>
  ) : null;

  const noteActions =
    !isEditing && (onUpdateNote || onDeleteNote) ? (
      <div className="mt-2 flex items-center gap-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/entry:opacity-100 sm:focus-within:opacity-100">
        {onUpdateNote ? (
          <button
            type="button"
            onClick={handleEdit}
            disabled={disabled}
            aria-label="Edit progress note"
            className={cn(
              'text-muted-foreground hover:bg-muted/60 hover:text-foreground grid place-items-center rounded-md transition-colors',
              actionSizeClass
            )}
          >
            <Pencil className="size-3.5" />
          </button>
        ) : null}
        {onDeleteNote ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                disabled={disabled}
                aria-label="Delete progress note"
                className={cn(
                  'text-muted-foreground hover:bg-destructive/10 hover:text-destructive-text grid place-items-center rounded-md transition-colors',
                  actionSizeClass
                )}
              >
                <Trash2 className="size-3.5" />
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {imageUrl ? 'Delete progress picture' : 'Delete progress note'}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to delete this{' '}
                  {imageUrl ? 'progress picture' : 'progress note'} from {formattedDate}? This
                  action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  disabled={disabled}
                  className={buttonVariants({ variant: 'glass-destructive' })}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
    ) : null;

  return (
    <>
      <div className={cn('min-w-0', contentLayoutClassName)}>
        {imageBlock}
        <div className={cn('text-foreground min-w-0 flex-1', textClassName)}>{editorBody}</div>
      </div>
      {noteActions}
    </>
  );
}
