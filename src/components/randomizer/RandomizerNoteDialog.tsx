import { useAutomaticReloadBlocker } from '@/utils/pwa/automaticReload';
import { SquarePen } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

interface RandomizerNoteDialogProps {
  defaultContent: string;
  projectAction?: boolean;
  triggerLabel?: string;
  title?: string;
  description?: string;
  textareaLabel?: string;
  isSaving?: boolean;
  disabled?: boolean;
  onSave: (content: string) => Promise<void>;
}

export function RandomizerNoteDialog({
  defaultContent,
  projectAction,
  triggerLabel = 'Save page note',
  title = 'Save page note',
  description = 'Add an optional note to the selected coloring page.',
  textareaLabel = 'Page note',
  isSaving = false,
  disabled = false,
  onSave,
}: RandomizerNoteDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [content, setContent] = useState(defaultContent);
  useAutomaticReloadBlocker(isOpen || isSaving);

  const handleSave = async () => {
    if (!content.trim()) return;
    await onSave(content);
    setIsOpen(false);
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={open => {
        if (open) setContent(defaultContent);
        setIsOpen(open);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="glass"
          size="sm"
          className={
            projectAction ? 'h-auto min-h-9 px-1 whitespace-normal data-has-icon:px-1' : undefined
          }
        >
          {projectAction && <SquarePen className="hidden size-4 @min-[320px]:block" />}
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent layout="keyboard-safe">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{description}</DialogDescription>
        </DialogHeader>

        <Textarea
          value={content}
          onChange={event => setContent(event.target.value)}
          aria-label={textareaLabel}
          rows={6}
        />

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!content.trim() || isSaving || disabled}
            onClick={handleSave}
          >
            {isSaving ? 'Saving...' : 'Save note'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
