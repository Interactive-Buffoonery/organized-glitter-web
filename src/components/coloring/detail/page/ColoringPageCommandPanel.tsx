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
import { getActivityDayLabel } from '@/components/shared/activityDayLabel';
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
  onPhotos: () => void;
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
  onPhotos,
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
  const isCompleted = page.status === 'completed';
  const dayLabel =
    isCompleted || page.status === 'in_progress' || page.status === 'on_hold'
      ? getActivityDayLabel(page.startedAt, isCompleted ? page.completedAt : today, isCompleted)
      : null;
  const editDate = () => setIsDatesOpen(true);
  return (
    <aside className="space-y-6 lg:sticky lg:top-24" aria-label="Page details">
      {dialog}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <ColoringPageStatusSection
            status={page.status}
            triggerRef={triggerRef}
            onStatusChange={status =>
              requestChange(page.status, status, page.completedAt, () =>
                statusAction.changeStatus(status)
              )
            }
            disabled={statusAction.isPending}
          />
          {dayLabel && (
            <span className="text-muted-foreground text-sm tabular-nums">{dayLabel}</span>
          )}
        </div>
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
        <DetailSpecStrip
          items={[
            {
              id: 'medium',
              label: 'medium',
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
            {
              id: 'photos',
              label: page.photos.length === 1 ? 'photo' : 'photos',
              value: page.photos.length ? String(page.photos.length) : undefined,
              onClick: onPhotos,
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
        <ColoringPageDateLine
          startedAt={page.startedAt}
          completedAt={page.completedAt}
          revealedAt={book.isMystery ? page.revealedAt : undefined}
          userTimezone={userTimezone}
          onEdit={editDate}
        />
      </div>
      <div id="page-colors" className="scroll-mt-24">
        <ColorsSummary bookId={book.id} pageId={page.id} returnTo={returnTo} />
      </div>
      {book.isMystery && (
        <div className="border-border/60 border-t pt-6">
          <ColoringPageMysteryRevealSection
            page={page}
            userTimezone={userTimezone}
            isEditingReveal={mysteryReveal.isEditingReveal}
            revealedSubject={mysteryReveal.revealedSubject}
            onStartEditing={mysteryReveal.startRevealEditing}
            onCancelEditing={mysteryReveal.cancelRevealEditing}
            onRevealedSubjectChange={mysteryReveal.setRevealedSubject}
            onRevealSubmit={mysteryReveal.submitReveal}
            onClearReveal={mysteryReveal.clearReveal}
            disabled={mysteryReveal.isPending}
          />
        </div>
      )}
      <section className="border-border/60 hidden space-y-4 border-t pt-6 lg:block">
        <SectionHeading>About this page</SectionHeading>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Book</dt>
            <dd className="min-w-0 text-right">
              <Link
                className="decoration-primary/50 underline decoration-2 underline-offset-4"
                to={getColoringBookDetailPath(book.id, returnTo)}
              >
                {book.title}
              </Link>
            </dd>
          </div>
          {book.illustratorName && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Illustrator</dt>
              <dd className="text-right">{book.illustratorName}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Page</dt>
            <dd>
              {page.pageNumber} of {book.totalPages}
            </dd>
          </div>
        </dl>
      </section>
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
