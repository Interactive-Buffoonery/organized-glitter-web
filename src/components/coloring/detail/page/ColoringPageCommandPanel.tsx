import { PageTags } from '../PageTags';
import { ItemCollectionsSection } from '@/features/collections/ItemCollectionsSection';
import { collectionsEnabled } from '@/features/collections/flags';
import { useLayoutEffect, useRef, useState } from 'react';
import { ColorsSummary } from './ColorsSummary';
import { DetailFields } from '@/components/shared/DetailFields';
import { Button } from '@/components/ui/button';
import { ColoringPageDateLine } from './ColoringPageDateLine';
import { FinishDatePrompt } from './FinishDatePrompt';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import type { UseColoringPageLifecycleDatesResult } from '@/hooks/coloring/useColoringPageLifecycleDates';
import type { UseColoringPageMediumSelectionResult } from '@/hooks/coloring/useColoringPageMediumSelection';
import type { UseColoringPageMysteryRevealResult } from '@/hooks/coloring/useColoringPageMysteryReveal';
import type { UseColoringPageStatusActionResult } from '@/hooks/coloring/useColoringPageStatusAction';
import { SectionHeading } from '@/components/shared/Section';
import { MediumPickerInline } from '@/components/coloring/mediums/MediumPickerInline';
import { DetailSheet } from '@/components/shared/DetailSheet';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import type { ColoringMediumRecord } from '@/types/coloringMedium';
import { getCurrentDateInUserTimezone } from '@/utils/date/timezoneUtils';
import { ColoringPageLifecycleDateSection } from './ColoringPageLifecycleDateSection';
import { ColoringPageMysteryRevealSection } from './ColoringPageMysteryRevealSection';
import { ColoringPageStatusSection } from './ColoringPageStatusSection';

interface ColoringPageCommandPanelProps {
  page: ColoringPageDTO;
  userId?: string;
  book: ColoringBookDTO;
  mediums: ColoringMediumRecord[];
  isMediumsLoading: boolean;
  userTimezone: string;
  statusAction: UseColoringPageStatusActionResult;
  lifecycleDates: UseColoringPageLifecycleDatesResult;
  mediumSelection: UseColoringPageMediumSelectionResult;
  mysteryReveal: UseColoringPageMysteryRevealResult;
  returnTo: string;
  editOpen: boolean;
  onEditOpenChange: (open: boolean) => void;
}

export function ColoringPageCommandPanel({
  page,
  book,
  userId,
  mediums,
  isMediumsLoading,
  userTimezone,
  statusAction,
  lifecycleDates,
  mediumSelection,
  mysteryReveal,
  returnTo,
  editOpen,
  onEditOpenChange,
}: ColoringPageCommandPanelProps) {
  const { requestChange, dialog, triggerRef } = useCompletionStatusConfirmation({
    subject: 'page',
  });
  const [editingDate, setEditingDate] = useState<'startedAt' | 'completedAt' | null>(null);
  const selectedMediums = mediums.filter(medium =>
    mediumSelection.selectedMediumIds.includes(medium.id)
  );
  const today = getCurrentDateInUserTimezone(userTimezone);
  const editPage = () => onEditOpenChange(true);
  const isDatesOpen = editingDate !== null;
  const datesSection = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (isDatesOpen) datesSection.current?.scrollIntoView?.({ block: 'nearest' });
  }, [isDatesOpen]);
  const unsavedDates =
    lifecycleDates.startedAtDraft !== lifecycleDates.startedAtValue ||
    lifecycleDates.completedAtDraft !== lifecycleDates.completedAtValue;
  const closeDates = () => {
    lifecycleDates.setStartedAtDraft(lifecycleDates.startedAtValue);
    lifecycleDates.setCompletedAtDraft(lifecycleDates.completedAtValue);
    setEditingDate(null);
  };
  return (
    <aside
      className="contents lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:block lg:space-y-6 lg:self-start [&_a]:min-h-11 [&_a]:min-w-11 [&_button]:min-h-11 [&_button]:min-w-11"
      aria-label="Page details"
    >
      {dialog}
      <div className="order-3 min-w-0">
        <ColoringPageStatusSection
          status={page.status}
          triggerRef={triggerRef}
          onStatusChange={status =>
            requestChange(page.status, status, page.completedAt, () =>
              statusAction.changeStatus(status)
            )
          }
          disabled={statusAction.isPending}
          saving={statusAction.isSavingStatus}
        />
        <section
          ref={datesSection}
          aria-label="Page dates"
          className="border-border/60 mt-6 border-t pt-4 max-lg:scroll-mb-[calc(var(--bottom-nav-total-height)+1rem)]"
        >
          <div className="flex items-center justify-between gap-2">
            <SectionHeading>Page dates</SectionHeading>
            <Button
              type="button"
              variant="link"
              className="px-0"
              aria-expanded={isDatesOpen}
              aria-label={isDatesOpen ? undefined : 'Edit page dates'}
              disabled={lifecycleDates.isPending}
              onClick={isDatesOpen ? closeDates : () => setEditingDate('startedAt')}
            >
              {isDatesOpen ? (unsavedDates ? 'Cancel' : 'Done') : 'Edit'}
            </Button>
          </div>
          {isDatesOpen ? (
            <ColoringPageLifecycleDateSection dates={lifecycleDates} focusField={editingDate} />
          ) : (
            <>
              <FinishDatePrompt
                status={page.status}
                completedAt={page.completedAt}
                disabled={lifecycleDates.isPending}
                onPickDate={() => setEditingDate('completedAt')}
                onToday={() => {
                  lifecycleDates.setCompletedAtDraft(today);
                  void lifecycleDates.saveCompletedAt();
                }}
              />
              <ColoringPageDateLine
                showMissingFinish={page.status !== 'completed'}
                startedAt={page.startedAt}
                completedAt={page.completedAt}
                revealedAt={book.isMystery ? page.revealedAt : undefined}
                userTimezone={userTimezone}
                onEdit={field =>
                  field === 'revealedAt'
                    ? mysteryReveal.startRevealEditing()
                    : setEditingDate(field)
                }
              />
            </>
          )}
        </section>
      </div>
      <div className="border-border/60 divide-border/60 order-4 min-w-0 divide-y border-t pt-6 *:py-6 *:first:pt-0 *:last:pb-0">
        <section>
          <div className="mb-2 flex items-center justify-between gap-3">
            <SectionHeading>About this page</SectionHeading>
            <Button
              type="button"
              variant="link"
              className="p-0"
              aria-label="Edit page details"
              onClick={editPage}
            >
              Edit
            </Button>
          </div>
          <DetailFields
            items={[
              {
                label: 'Coloring mediums',
                value: selectedMediums.map(medium => medium.name).join(', '),
              },
            ]}
            onEdit={editPage}
          />
        </section>
        {userId && collectionsEnabled() && <PageTags key={page.id} user={userId} page={page.id} />}
        {userId && collectionsEnabled() && (
          <ItemCollectionsSection
            user={userId}
            item={{
              kind: 'page',
              id: page.id,
              title: page.revealedSubject.trim() || `Page ${page.pageNumber}`,
              subtitle: book.title,
            }}
          />
        )}
        <div id="page-colors" className="scroll-mt-[calc(var(--site-header-total-height)+5.5rem)]">
          <ColorsSummary
            bookLabel={`${book.title}, page ${page.pageNumber}`}
            bookId={book.id}
            pageId={page.id}
            returnTo={returnTo}
          />
        </div>
        {book.isMystery && (
          <div>
            <ColoringPageMysteryRevealSection
              page={page}
              userTimezone={userTimezone}
              isEditingReveal={mysteryReveal.isEditingReveal}
              revealedSubject={mysteryReveal.revealedSubject}
              revealedDate={mysteryReveal.revealedDate}
              onRevealedDateChange={mysteryReveal.setRevealedDate}
              onStartEditing={mysteryReveal.startRevealEditing}
              onCancelEditing={mysteryReveal.cancelRevealEditing}
              onRevealedSubjectChange={mysteryReveal.setRevealedSubject}
              onRevealSubmit={mysteryReveal.submitReveal}
              onClearReveal={mysteryReveal.clearReveal}
              disabled={mysteryReveal.isPending}
            />
          </div>
        )}
      </div>
      <DetailSheet
        title="Edit page"
        description="Update this page’s coloring mediums."
        open={editOpen}
        onOpenChange={onEditOpenChange}
      >
        {editOpen && (
          <MediumPickerInline
            key={page.id}
            mediums={mediums}
            isLoading={isMediumsLoading}
            selection={mediumSelection}
          />
        )}
      </DetailSheet>
    </aside>
  );
}
