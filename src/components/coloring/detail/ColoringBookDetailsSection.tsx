import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import type { ColoringBookMetadataItem } from './coloringBookDetailData';

const hasValue = ({ value }: ColoringBookMetadataItem) =>
  value !== undefined && value !== null && value !== '' && value !== false;

export const BookFields = ({
  items,
  onEdit,
  showEmptyAction = true,
}: {
  items: ColoringBookMetadataItem[];
  onEdit: () => void;
  showEmptyAction?: boolean;
}) => (
  <>
    <dl className="flex flex-col gap-1">
      {items.map(item => (
        <div
          key={item.label}
          className={`flex items-baseline justify-between gap-3 py-1 text-sm ${hasValue(item) ? '' : 'pointer-coarse:hidden'}`}
        >
          <dt className="text-muted-foreground shrink-0">{item.label}</dt>
          <dd className="min-w-0 text-right break-words">
            {hasValue(item) ? (
              item.href ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-link inline-flex max-w-full items-center wrap-anywhere underline underline-offset-4 pointer-coarse:min-h-11"
                >
                  {item.value}
                </a>
              ) : (
                item.value
              )
            ) : (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                aria-label={`Add ${item.label}`}
                onClick={onEdit}
              >
                Add
              </Button>
            )}
          </dd>
        </div>
      ))}
    </dl>
    {showEmptyAction && !items.some(hasValue) && (
      <Button
        type="button"
        variant="link"
        className="hidden min-h-11 p-0 pointer-coarse:inline-flex"
        onClick={onEdit}
      >
        Add details
      </Button>
    )}
  </>
);

export const ColoringBookDetailsSection = ({
  items,
  dates = [],
  onEdit,
  showHeading = true,
}: {
  items: ColoringBookMetadataItem[];
  dates?: ColoringBookMetadataItem[];
  onEdit: () => void;
  showHeading?: boolean;
}) => {
  const hasDates = dates.some(hasValue);
  return (
    <section className="space-y-3">
      {showHeading && <SectionHeading>About this book</SectionHeading>}
      <BookFields items={items} onEdit={onEdit} showEmptyAction={!hasDates} />
      {dates.length ? (
        <div className={hasDates ? undefined : 'pointer-coarse:hidden'}>
          <SectionHeading as="h3">Dates</SectionHeading>
          <BookFields items={dates} onEdit={onEdit} showEmptyAction={false} />
        </div>
      ) : null}
    </section>
  );
};
