import React, { useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { CompactRowActions } from '@/components/manage-lists/CompactRowActions';
import { restoreRowActionFocus } from '@/components/manage-lists/restoreRowActionFocus';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Loader2, Pencil } from 'lucide-react';
import FormField from '@/components/projects/form/FormField';
import type { Tag, TagFormValues } from '@/types/tag';
import { TagNameField } from './TagNameField';
import { TAG_NAME_MAX_LENGTH, validateTagName } from './tagNameValidation';
import { ColorPicker } from './ColorPicker';
import { useUpdateTag } from '@/hooks/mutations/useUpdateTag';
import { useUpdateColoringTag } from '@/hooks/mutations/coloring/useUpdateColoringTag';
import { logger } from '@/utils/logger';

interface EditTagDialogProps {
  tag: Tag;
  onCompactDelete?: (trigger: HTMLButtonElement) => void;
  vocabulary?: 'diamond' | 'coloring';
}

/**
 * Error Handling Strategy:
 *
 * This component implements a two-level error handling approach:
 *
 * 1. Global Error Handling (useUpdateTag / useUpdateColoringTag hooks):
 *    - Provides comprehensive error categorization and user-friendly toast notifications
 *    - Handles authentication errors, duplicate name errors, and general failures
 *    - Automatically invalidates relevant queries on success
 *
 * 2. Component-Level Error Handling (onError callback):
 *    - Provides immediate UI feedback by keeping the dialog open for retry
 *    - Logs component-specific error context for debugging
 *    - Works alongside global handling to ensure users can recover from errors
 *
 * This ensures users receive both immediate feedback (toast notifications) and
 * appropriate UI state management (dialog remains open for retry on errors).
 */

const EditTagDialog = ({ tag, vocabulary = 'diamond', onCompactDelete }: EditTagDialogProps) => {
  const [tagName, setTagName] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const compactTrigger = useRef<HTMLButtonElement>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const initialTagRef = useRef(tag);
  const nameError =
    hasSubmitted || tagName.trim().length > TAG_NAME_MAX_LENGTH
      ? validateTagName(tagName)
      : undefined;
  const updateDiamondTagMutation = useUpdateTag();
  const updateColoringTagMutation = useUpdateColoringTag();
  const updateTagMutation =
    vocabulary === 'coloring' ? updateColoringTagMutation : updateDiamondTagMutation;

  const handleOpenChange = (open: boolean) => {
    setHasSubmitted(false);
    if (open) {
      initialTagRef.current = tag;
      setTagName(tag.name);
      setSelectedColor(tag.color);
    }
    setIsDialogOpen(open);
  };

  const handleUpdateTag = async (e: React.FormEvent) => {
    e.preventDefault();

    setHasSubmitted(true);
    if (validateTagName(tagName)) {
      requestAnimationFrame(() => nameInputRef.current?.focus());
      return;
    }

    const updates: Partial<TagFormValues> = { name: tagName.trim(), color: selectedColor };
    if (vocabulary === 'coloring') {
      const initialTag = initialTagRef.current;
      if (updates.name === initialTag.name.trim()) delete updates.name;
      if (updates.color === initialTag.color) delete updates.color;
      if (updates.name === undefined && updates.color === undefined) {
        setIsDialogOpen(false);
        return;
      }
    }

    updateTagMutation.mutate(
      { id: tag.id, updates },
      {
        onSuccess: () => {
          setIsDialogOpen(false);
          // Global success toast notification is handled by the update hook.
        },
        onError: (error: unknown) => {
          // Component-level error handling for immediate user feedback
          // This works alongside the global error handling in the update hook
          logger.error('EditTagDialog: Failed to update tag:', { error });

          // Keep dialog open so user can retry
          // Global error toast is already shown by the update hook, but we ensure
          // the user can immediately see the form is still available for retry
          const errorMessage =
            error instanceof Error ? error.message : 'An unexpected error occurred';

          // Show additional inline feedback if needed for specific validation errors
          if (errorMessage.includes('name already exists')) {
            // The global toast will handle the notification, but we keep the dialog open
            // so the user can modify the tag name and try again
            return;
          }

          // For other errors, the global toast notification from the update hook provides feedback
          // Dialog remains open for user to retry or cancel
        },
      }
    );
  };

  return (
    <Dialog open={isDialogOpen} onOpenChange={handleOpenChange}>
      {onCompactDelete && (
        <CompactRowActions
          name={tag.name}
          onEdit={trigger => {
            compactTrigger.current = trigger;
            handleOpenChange(true);
          }}
          onDelete={onCompactDelete}
        />
      )}
      <DialogTrigger asChild>
        <Button
          type="button"
          onClick={() => {
            compactTrigger.current = null;
          }}
          variant="ghost"
          size="sm"
          className={cn(
            'text-primary hover:bg-primary/10 hover:text-primary',
            onCompactDelete && 'hidden sm:inline-flex'
          )}
        >
          <Pencil className="size-4" />
          <span className="sr-only">Edit {tag.name}</span>
        </Button>
      </DialogTrigger>
      <DialogContent
        layout="keyboard-safe"
        onCloseAutoFocus={event => restoreRowActionFocus(event, compactTrigger.current)}
      >
        <DialogHeader>
          <DialogTitle>Edit Tag</DialogTitle>
          <DialogDescription>Update the name and color of this tag.</DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleUpdateTag}>
          <div className="space-y-4 py-4">
            <TagNameField
              ref={nameInputRef}
              value={tagName}
              onChange={setTagName}
              disabled={updateTagMutation.isPending}
              error={nameError}
            />

            <FormField id="edit-tag-color" label="Color">
              <ColorPicker
                value={selectedColor}
                onChange={setSelectedColor}
                disabled={updateTagMutation.isPending}
              />
            </FormField>
          </div>

          <DialogFooter>
            <Button type="submit" disabled={updateTagMutation.isPending}>
              {updateTagMutation.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Update Tag
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EditTagDialog;
