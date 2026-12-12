import { ArrowUpRight } from 'lucide-react';
import { ConflictNotice } from '@/components/drafts/EditConflictPanel';
import { Button } from '@/components/ui/button';
import {
  COLORING_BOOK_FORMAT_OPTIONS,
  COLORING_BOOK_LANGUAGE_OPTIONS,
  COLORING_BOOK_STATUS_OPTIONS,
  optionLabel,
} from '@/constants/coloringBookMetadata';
import type { ColoringBookFormValues } from '@/schemas/coloring/coloringBook.schema';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import { formatColoringBookDate } from './coloringBookPresentation';

interface Props {
  book: ColoringBookDTO;
  draft: ColoringBookFormValues;
  originalTitle: string;
  tagsChanged: boolean;
  expectedRevision: number;
  publishers: { id: string; name: string }[];
  illustrators: { id: string; name: string }[];
  onKeepDraft: (reviewedRevision?: number) => Promise<boolean>;
}

function differences({ book, draft, publishers, illustrators, tagsChanged }: Props) {
  const rows: { label: string; saved: string; edit: string }[] = [];
  function compare(label: string, saved: unknown, edit: unknown) {
    const left = String(saved ?? '').trim();
    const right = String(edit ?? '').trim();
    if (left !== right) rows.push({ label, saved: left || 'Empty', edit: right || 'Empty' });
  }
  const name = (items: Props['publishers'], id?: string) =>
    id ? (items.find(item => item.id === id)?.name ?? 'Unavailable') : '';
  compare('Title', book.title, draft.title);
  if (book.publisherId !== draft.publisher) {
    compare(
      'Publisher',
      book.publisherName || name(publishers, book.publisherId),
      name(publishers, draft.publisher)
    );
  }
  if (book.illustratorId !== draft.illustrator) {
    compare(
      'Illustrator',
      book.illustratorName || name(illustrators, book.illustratorId),
      name(illustrators, draft.illustrator)
    );
  }
  compare('Pages', book.totalPages, draft.totalPages);
  compare(
    'Format',
    optionLabel(COLORING_BOOK_FORMAT_OPTIONS, book.bookFormat),
    optionLabel(COLORING_BOOK_FORMAT_OPTIONS, draft.bookFormat)
  );
  compare('Publication year', book.publicationYear, draft.publicationYear);
  compare('Edition', book.edition, draft.edition);
  compare('Series', book.series, draft.series);
  compare('Theme', book.theme, draft.theme);
  compare('ISBN', book.isbn, draft.isbn);
  compare(
    'Language',
    optionLabel(COLORING_BOOK_LANGUAGE_OPTIONS, book.language),
    optionLabel(COLORING_BOOK_LANGUAGE_OPTIONS, draft.language)
  );
  compare(
    'Status',
    optionLabel(COLORING_BOOK_STATUS_OPTIONS, book.status),
    optionLabel(COLORING_BOOK_STATUS_OPTIONS, draft.status)
  );
  compare('Mystery coloring book', book.isMystery ? 'Yes' : 'No', draft.isMystery ? 'Yes' : 'No');
  for (const [field, label] of [
    ['datePurchased', 'Purchased'],
    ['dateReceived', 'Received'],
    ['dateStarted', 'Started'],
    ['dateCompleted', 'Completed'],
  ] as const) {
    compare(label, formatColoringBookDate(book[field]), formatColoringBookDate(draft[field]));
  }
  compare('Source', book.sourceUrl, draft.sourceUrl);
  compare('Notes', book.notes, draft.notes);
  if (tagsChanged) {
    const labels = (tags: ColoringBookDTO['tags']) =>
      tags
        ?.map(tag => tag.name)
        .sort()
        .join(', ');
    compare('Tags', labels(book.tags), labels(draft.tags));
  }
  if (draft.coverImage || draft.coverImageRemoved) {
    compare(
      'Cover',
      book.coverImage ? 'Saved cover' : 'No cover',
      draft.coverImage ? 'New cover' : 'No cover'
    );
  }
  return rows;
}

export function ColoringBookConflict(props: Props) {
  const { book, expectedRevision, originalTitle, onKeepDraft } = props;
  const revision =
    book.revision !== undefined && book.revision > expectedRevision ? book.revision : undefined;
  const rows = revision === undefined ? [] : differences(props);
  const titleOnly = rows.length === 1 && rows[0].label === 'Title';
  return (
    <ConflictNotice focusOnMount>
      <p className="text-foreground text-sm font-medium">
        {titleOnly && originalTitle !== book.title
          ? 'The title changed elsewhere'
          : 'This coloring book changed elsewhere.'}
      </p>
      {rows.map(({ label, saved, edit }) => (
        <div key={label} className="space-y-1">
          {!titleOnly && <p className="text-sm font-medium">{label}</p>}
          <dl className="grid max-w-2xl gap-2.5 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-muted-foreground text-[13px] leading-[18px]">
                {titleOnly ? 'Latest saved title' : 'Latest saved'}
              </dt>
              <dd className="text-base leading-[22px] font-semibold [overflow-wrap:anywhere] whitespace-pre-wrap">
                {saved}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground text-[13px] leading-[18px]">
                Your unsaved draft
              </dt>
              <dd className="text-base leading-[22px] font-semibold [overflow-wrap:anywhere] whitespace-pre-wrap">
                {edit}
              </dd>
            </div>
          </dl>
        </div>
      ))}
      <p className="text-muted-foreground pt-2.5 text-sm">
        {revision === undefined
          ? 'Your draft is here. Load the latest saved book to compare.'
          : titleOnly
            ? 'Saving your draft will replace the saved title.'
            : rows.length
              ? 'Saving your draft will replace the saved details shown here.'
              : 'There are no differences in the fields you’re saving.'}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="glass"
          className="min-h-11"
          onClick={() => window.open('/coloring/' + book.id, '_blank', 'noopener,noreferrer')}
        >
          View saved book <ArrowUpRight aria-hidden="true" className="size-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => void onKeepDraft(revision)}
        >
          {revision === undefined ? 'Load saved book' : 'Keep editing my draft'}
        </Button>
      </div>
    </ConflictNotice>
  );
}
