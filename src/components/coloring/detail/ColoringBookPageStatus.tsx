import { ContactSheetCell } from '@/components/coloring/ContactSheetCell';
import {
  COLORING_PAGE_STATUSES,
  getColoringPageStatusPresentation,
} from '@/components/coloring/coloringPagePresentation';
import { StatusPopover } from '@/components/shared/StatusPopover';
import { useColoringPageCommandExecutor } from '@/hooks/coloring/useColoringPageCommandExecutor';
import { useColoringPageStatusAction } from '@/hooks/coloring/useColoringPageStatusAction';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';

const STATUS_OPTIONS = COLORING_PAGE_STATUSES.map(getColoringPageStatusPresentation);

export function ColoringBookPageStatus({
  book,
  page,
  photo,
  returnTo,
  onEdit,
}: {
  book: ColoringBookDTO;
  page: ColoringPageDTO;
  photo?: string;
  returnTo: string;
  onEdit: () => void;
}) {
  const executor = useColoringPageCommandExecutor('coloring_book_detail');
  const action = useColoringPageStatusAction(page, executor);
  const { requestChange, dialog, triggerRef } = useCompletionStatusConfirmation({
    subject: 'page',
  });

  return (
    <div className="border-border bg-card/60 flex items-center justify-between gap-2 rounded-xl border p-2">
      <ContactSheetCell
        bookId={book.id}
        page={page}
        latestPhoto={photo}
        returnTo={returnTo}
        isMysteryBook={book.isMystery}
        featured
      />
      <StatusPopover
        label={`Change status for page ${page.pageNumber}`}
        options={STATUS_OPTIONS}
        current={getColoringPageStatusPresentation(page.status)}
        align="end"
        triggerRef={triggerRef}
        pending={action.isPending}
        onChange={status => {
          if (status === page.status) return;
          onEdit();
          void requestChange(page.status, status, page.completedAt, () =>
            action.changeStatus(status)
          );
        }}
      />
      {dialog}
    </div>
  );
}
