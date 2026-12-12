import { useRef, useState } from 'react';
import MarkdownContent from '@/components/notes/MarkdownContent';
import RichTextEditor from '@/components/notes/RichTextEditor.lazy';
import { SectionHeading } from '@/components/shared/Section';
import { textLinkActionClass } from '@/components/ui/variants';
import { useSessionDraft } from '@/hooks/useSessionDraft';
import { cn } from '@/lib/utils';
import { sessionDraftKeys } from '@/services/auth/sessionDraftKeys';
import { getNotePreview, isLegacyHtmlNote } from '@/utils/progressNoteContent';

interface ColoringBookNotesSectionProps {
  bookId: string;
  accountId?: string;
  notes: string;
  readOnly: boolean;
  onSave: (nextNotes: string) => Promise<void>;
}

export const ColoringBookNotesSection = ({
  bookId,
  accountId,
  notes,
  readOnly,
  onSave,
}: ColoringBookNotesSectionProps) => {
  const recovered = useSessionDraft<string>(
    sessionDraftKeys.coloringBookNotes(bookId),
    accountId,
    (): string | undefined => (draft !== null && draft !== notes ? draft : undefined),
    setRestoredDraft
  );
  const [draft, setDraft] = useState<string | null>(recovered ?? null);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const restoreFocus = useRef(false);
  const hasNotes = Boolean(notes.trim());
  const { visibleText, hasHiddenHtmlBlock } = getNotePreview(notes);
  const showLegacyHint = hasHiddenHtmlBlock || (!visibleText && isLegacyHtmlNote(notes));
  const long = visibleText.length > 0 && (visibleText.length > 280 || notes.split('\n').length > 5);

  function setRestoredDraft(value: string) {
    setDraft(value);
  }

  const closeEditor = () => {
    restoreFocus.current = true;
    setDraft(null);
  };

  const save = async () => {
    if (draft === null || saving || readOnly) return;
    setSaving(true);
    try {
      await onSave(draft);
      closeEditor();
    } catch {
      // The route reports the save error. Keep the editor and draft open for retry.
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-2xl" aria-label="Notes about this book">
      <div className="flex flex-wrap items-center gap-x-3">
        <SectionHeading>Notes about this book</SectionHeading>
        {draft === null && (
          <button
            ref={button => {
              if (button && restoreFocus.current) {
                if (button.disabled) return;
                restoreFocus.current = false;
                button.focus();
              }
            }}
            type="button"
            className={textLinkActionClass}
            onClick={() => setDraft(notes)}
            disabled={readOnly}
          >
            {hasNotes ? 'Edit notes' : 'Add note'}
          </button>
        )}
      </div>
      {draft !== null ? (
        <div className="space-y-2">
          <RichTextEditor
            value={draft}
            onChange={setDraft}
            placeholder="Add a note about this book"
            ariaLabel="Coloring book notes"
            disabled={saving || readOnly}
          />
          <div className="flex justify-end gap-5">
            <button
              type="button"
              className={textLinkActionClass}
              onClick={closeEditor}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className={textLinkActionClass}
              onClick={() => void save()}
              disabled={saving || readOnly}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : hasNotes ? (
        <>
          {showLegacyHint && (
            <p className="text-muted-foreground text-sm">
              This note uses an older format. Edit it to view or update its contents.
            </p>
          )}
          <div className={cn('text-sm wrap-anywhere', long && !expanded && 'line-clamp-4')}>
            <MarkdownContent content={notes} />
          </div>
          {long && (
            <button
              type="button"
              className={textLinkActionClass}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}
        </>
      ) : null}
    </section>
  );
};
