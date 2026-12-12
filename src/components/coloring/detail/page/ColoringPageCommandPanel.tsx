import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ColorsSummary } from './ColorsSummary';
import { DetailSpecStrip } from './DetailSpecStrip';
import { ColoringPageDateLine } from './ColoringPageDateLine';
import { FinishDatePrompt } from './FinishDatePrompt';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import type { UseColoringPageLifecycleDatesResult } from '@/hooks/coloring/useColoringPageLifecycleDates';
import type { UseColoringPageMediumSelectionResult } from '@/hooks/coloring/useColoringPageMediumSelection';
import type { UseColoringPageMysteryRevealResult } from '@/hooks/coloring/useColoringPageMysteryReveal';
import type { UseColoringPageStatusActionResult } from '@/hooks/coloring/useColoringPageStatusAction';
import { useColorKeys } from '@/hooks/queries/coloring/useColorKeys';
import { useAuth } from '@/hooks/useAuth';
import { SectionHeading } from '@/components/shared/Section';
import { MediumPickerInline } from '@/components/coloring/mediums/MediumPickerInline';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import type { ColoringMediumRecord } from '@/types/coloringMedium';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import { getCurrentDateInUserTimezone } from '@/utils/date/timezoneUtils';
import { ColoringPageLifecycleDateSection } from './ColoringPageLifecycleDateSection';
import { ColoringPageMysteryRevealSection } from './ColoringPageMysteryRevealSection';
import { ColoringPageStatusSection } from './ColoringPageStatusSection';

interface ColoringPageCommandPanelProps {
  page: ColoringPageDTO;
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
  const { user } = useAuth();
  const keys = useColorKeys(page.id, user?.id ?? '');
  const [isDatesOpen, setIsDatesOpen] = useState(false);
  const [isMediumsOpen, setIsMediumsOpen] = useState(false);
  const selectedMediums = mediums.filter(medium =>
    mediumSelection.selectedMediumIds.includes(medium.id)
  );
  const today = getCurrentDateInUserTimezone(userTimezone);
  const editDate = () => setIsDatesOpen(true);
  return (
    <aside
      className="contents lg:sticky lg:top-[calc(var(--site-header-total-height)+5.5rem)] lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:block lg:space-y-6 lg:self-start"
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
        <FinishDatePrompt
          key={`${page.id}:${page.status}`}
          status={page.status}
          completedAt={page.completedAt}
          disabled={lifecycleDates.isPending}
          onPickDate={editDate}
          onToday={() => {
            lifecycleDates.setCompletedAtDraft(today);
            void lifecycleDates.saveCompletedAt();
          }}
        />
        <ColoringPageDateLine
          startedAt={page.startedAt}
          completedAt={page.completedAt}
          revealedAt={book.isMystery ? page.revealedAt : undefined}
          userTimezone={userTimezone}
          onEdit={field =>
            field === 'revealedAt' ? mysteryReveal.startRevealEditing() : editDate()
          }
        />
      </div>
      <div className="order-5 min-w-0 space-y-6">
        <section className="border-border/60 border-t pt-6">
          <SectionHeading className="mb-3">About this page</SectionHeading>
          <DetailSpecStrip
            items={[
              {
                id: 'medium',
                label: 'coloring mediums',
                value: selectedMediums.length
                  ? selectedMediums.map(medium => medium.name).join(', ')
                  : undefined,
                onClick: () => setIsMediumsOpen(open => !open),
                expanded: isMediumsOpen,
                controls: 'coloring-page-mediums',
              },
              {
                id: 'colors',
                label: 'colors',
                value: keys.isError
                  ? 'Unavailable'
                  : keys.isPending
                    ? 'Loading…'
                    : keys.data?.length
                      ? String(keys.data.length)
                      : undefined,
                onClick: () =>
                  document
                    .getElementById('page-colors')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
              },
            ]}
          />
          {isMediumsOpen && (
            <div className="border-border bg-card/60 rounded-lg border p-4">
              <MediumPickerInline
                key={page.id}
                id="coloring-page-mediums"
                mediums={mediums}
                isLoading={isMediumsLoading}
                selection={mediumSelection}
                onDone={() => setIsMediumsOpen(false)}
              />
            </div>
          )}
          <dl className="hidden text-sm lg:block">
            <div className="border-border/40 flex min-h-11 items-center justify-between gap-4 border-b last:border-b-0">
              <dt className="text-muted-foreground">Book</dt>
              <dd className="min-w-0 text-right [overflow-wrap:anywhere]">
                <Link
                  className="decoration-primary/50 underline decoration-2 underline-offset-4"
                  to={getColoringBookDetailPath(book.id, returnTo)}
                >
                  {book.title}
                </Link>
              </dd>
            </div>
            {book.illustratorName && (
              <div className="border-border/40 flex min-h-11 items-center justify-between gap-4 border-b last:border-b-0">
                <dt className="text-muted-foreground">Illustrator</dt>
                <dd className="min-w-0 text-right [overflow-wrap:anywhere]">
                  {book.illustratorName}
                </dd>
              </div>
            )}
            <div className="border-border/40 flex min-h-11 items-center justify-between gap-4 border-b last:border-b-0">
              <dt className="text-muted-foreground">Page</dt>
              <dd>
                {page.pageNumber} of {book.totalPages}
              </dd>
            </div>
          </dl>
        </section>
        <div id="page-colors" className="scroll-mt-[calc(var(--site-header-total-height)+5.5rem)]">
          <ColorsSummary bookId={book.id} pageId={page.id} returnTo={returnTo} />
        </div>
        {book.isMystery && (
          <div className="border-border/60 border-t pt-6">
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
      <Dialog
        open={editOpen || isDatesOpen}
        onOpenChange={open => {
          if (!open) {
            setIsDatesOpen(false);
            onEditOpenChange(false);
          }
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editOpen ? 'Edit page' : 'Page dates'}</DialogTitle>
          </DialogHeader>
          {(editOpen || isDatesOpen) && (
            <ColoringPageLifecycleDateSection
              startedAtValue={lifecycleDates.startedAtValue}
              completedAtValue={lifecycleDates.completedAtValue}
              startedAtDraft={lifecycleDates.startedAtDraft}
              completedAtDraft={lifecycleDates.completedAtDraft}
              onStartedAtDraftChange={lifecycleDates.setStartedAtDraft}
              onCompletedAtDraftChange={lifecycleDates.setCompletedAtDraft}
              onStartedAtSave={lifecycleDates.saveStartedAt}
              onCompletedAtSave={lifecycleDates.saveCompletedAt}
              onStartedAtClear={lifecycleDates.clearStartedAt}
              onCompletedAtClear={lifecycleDates.clearCompletedAt}
              disabled={lifecycleDates.isPending}
            />
          )}
          {editOpen && (
            <MediumPickerInline
              key={page.id}
              mediums={mediums}
              isLoading={isMediumsLoading}
              selection={mediumSelection}
            />
          )}
        </DialogContent>
      </Dialog>
    </aside>
  );
}
