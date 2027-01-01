import { Button } from '@/components/ui/button';
import { countUnit } from '@/utils/countUnit';
import { getColoringBookStatusLabel, getColoringPageStatusLabel } from '@/utils/statusColors';
import { normalizedName, type ColoringRow } from '../csv/coloringCsv';

function details(row: ColoringRow) {
  const { book, page } = row;
  const values = book
    ? [
        book.total_pages + ' ' + countUnit(book.total_pages, 'page'),
        book.status && 'Status → ' + getColoringBookStatusLabel(book.status),
        book.series && 'Series → ' + book.series,
        book.theme && 'Theme → ' + book.theme,
        book.isbn && 'ISBN → ' + book.isbn,
        book.date_purchased && 'Purchased → ' + book.date_purchased,
        book.date_started && 'Started → ' + book.date_started,
        book.date_completed && 'Completed → ' + book.date_completed,
      ]
    : [
        page?.status && 'Status → ' + getColoringPageStatusLabel(page.status),
        page?.revealed_subject && 'Subject → ' + page.revealed_subject,
        row.revealDay && 'Revealed → ' + row.revealDay,
        page?.started_at && 'Started → ' + page.started_at,
        page?.completed_at && 'Completed → ' + page.completed_at,
        row.mediums?.length && 'Add mediums → ' + row.mediums.join(', '),
      ];
  if (row.tags.length) values.push('Add tags → ' + row.tags.join(', '));
  return values.filter(Boolean).join('\n');
}

function missingBooks(rows: ColoringRow[]) {
  const books = new Map<string, { name: string; pages: Set<number> }>();
  for (const row of rows) {
    if (row.skip !== 'Book missing' || !row.number) continue;
    const fields = [row.title, row.publisher, row.illustrator];
    const key = JSON.stringify(fields.map(normalizedName));
    const group = books.get(key) ?? {
      name: fields.filter(Boolean).join(' · '),
      pages: new Set<number>(),
    };
    group.pages.add(row.number);
    books.set(key, group);
  }
  return [...books.values()];
}

export function ColoringCsvReview({
  rows,
  filename,
  disabled,
  onSave,
  onChoose,
}: {
  rows: ColoringRow[];
  filename: string;
  disabled: boolean;
  onSave: () => void;
  onChoose: () => void;
}) {
  const books = !!rows[0]?.book;
  const count = rows.filter(r => !r.skip).length;
  const label = count + ' ' + countUnit(count, books ? 'book' : 'page');
  const missing = missingBooks(rows);
  const remaining = rows.filter(row => row.skip !== 'Book missing');
  return (
    <div className="space-y-3 wrap-anywhere">
      {count > 0 && (
        <div>
          <p className="font-semibold">
            {label} to {books ? 'add' : 'update'}
            {rows.length > count ? ', ' + (rows.length - count) + ' to skip' : ''}
          </p>
          <p className="text-muted-foreground text-sm">{filename}</p>
        </div>
      )}
      {remaining.length > 0 && (
        <ul className="max-h-60 overflow-auto text-sm">
          {remaining.map((row, i) => (
            <li className="border-border border-b py-2" key={i}>
              <strong>
                {[row.title, row.publisher, row.illustrator, row.number && 'Page ' + row.number]
                  .filter(Boolean)
                  .join(' · ')}
              </strong>
              <p className="whitespace-pre-line">
                {row.skip ? 'Skipped · ' + row.skip : details(row)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <div className="max-h-60 space-y-2 overflow-auto text-sm">
          {missing.map(({ name, pages }, i) => (
            <div key={i}>
              <p className="text-muted-foreground">{name}</p>
              <strong>
                {pages.size === 1 ? 'Page' : 'Pages'}{' '}
                {new Intl.ListFormat('en').format([...pages].sort((a, b) => a - b).map(String))}{' '}
                can't be updated as we couldn't find the coloring book in your library.
              </strong>
            </div>
          ))}
          <p>Check the book title spelling in your file, or add or import the book first.</p>
        </div>
      )}
      {count > 0 && !books && (
        <p className="text-sm">Leave cells blank for details you don’t want to change.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {count > 0 ? (
          <Button type="button" disabled={disabled} onClick={onSave}>
            {books ? 'Add' : 'Update'} {label}
          </Button>
        ) : (
          missing.length > 0 && (
            <Button type="button" disabled={disabled} onClick={onChoose}>
              Choose books CSV
            </Button>
          )
        )}
        <Button type="button" variant="link" disabled={disabled} onClick={onChoose}>
          {!count && missing.length ? 'Choose another pages CSV' : 'Choose another file'}
        </Button>
      </div>
    </div>
  );
}
