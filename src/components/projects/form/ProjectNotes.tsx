import { useAutomaticReloadBlocker } from '@/utils/pwa/automaticReload';
import { useMemo, useState } from 'react';
import { createLogger } from '@/utils/logger';
import RichTextEditor from '@/components/notes/RichTextEditor.lazy';
import { getDetailNotePreview } from '@/utils/detailNotePreview';
import { DetailNotePreview } from '@/components/notes/DetailNotePreview';
import type { MarkdownString } from '@/types/markdown';
import { useSessionDraft } from '@/hooks/useSessionDraft';

const logger = createLogger('ProjectNotes');

interface ProjectNotesProps {
  notes: MarkdownString;
  sessionDraftKey?: string;
  accountId?: string;
  onSave?: (notes: MarkdownString) => Promise<void>;
  readOnly?: boolean;
  placeholder?: string;
}

const TEXT_LINK_CLASSES =
  'text-foreground decoration-primary/50 hover:decoration-primary text-sm font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:ring-ring/50 focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:outline-none disabled:opacity-60 disabled:cursor-not-allowed';

const ProjectNotes = ({
  notes,
  sessionDraftKey,
  accountId,
  onSave,
  readOnly = false,
  placeholder = 'Add any additional notes about this project...',
}: ProjectNotesProps) => {
  const restored = useSessionDraft<MarkdownString>(
    sessionDraftKey,
    accountId,
    (): MarkdownString | undefined =>
      isEditing && editableNotes !== notes ? editableNotes : undefined,
    draft => {
      setEditableNotes(draft);
      setIsEditing(true);
    }
  );
  const [restoredNotes] = useState(restored);
  const [isEditing, setIsEditing] = useState(restoredNotes !== undefined);
  const [editableNotes, setEditableNotes] = useState(restoredNotes ?? notes ?? '');
  const [expanded, setExpanded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  useAutomaticReloadBlocker(isEditing || isSaving);

  const preview = useMemo(() => getDetailNotePreview(notes, 200), [notes]);

  const handleEdit = () => {
    setEditableNotes(notes || '');
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!onSave) return;

    setIsSaving(true);
    try {
      await onSave(editableNotes);
      setIsEditing(false);
    } catch (error) {
      logger.error('Failed to save notes:', error);
    } finally {
      setIsSaving(false);
    }
  };

  if (readOnly) {
    return (
      <div>
        {notes ? (
          <DetailNotePreview preview={preview} />
        ) : (
          <span className="text-muted-foreground italic">No notes added yet.</span>
        )}
      </div>
    );
  }

  if (isEditing) {
    return (
      <div className="space-y-3">
        <RichTextEditor
          value={editableNotes}
          onChange={setEditableNotes}
          placeholder={placeholder}
          disabled={isSaving}
          ariaLabel="Project notes"
        />
        <div className="flex justify-end gap-5">
          <button
            type="button"
            onClick={handleCancel}
            disabled={isSaving}
            className={TEXT_LINK_CLASSES}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={TEXT_LINK_CLASSES}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative text-sm">
      <button
        type="button"
        onClick={handleEdit}
        aria-label={notes.trim() ? 'Edit notes' : 'Add note'}
        className={
          notes.trim()
            ? `${TEXT_LINK_CLASSES} absolute -top-12 right-0 min-h-11 px-2`
            : `${TEXT_LINK_CLASSES} min-h-11`
        }
      >
        {notes.trim() ? 'Edit' : 'Add note'}
      </button>
      {notes.trim() ? (
        <>
          <div className={preview.long && !expanded ? 'line-clamp-5' : undefined}>
            <DetailNotePreview preview={preview} className="text-sm" />
          </div>
          {preview.long && (
            <button
              type="button"
              className={`${TEXT_LINK_CLASSES} min-h-11`}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}
        </>
      ) : null}
    </div>
  );
};

export default ProjectNotes;
