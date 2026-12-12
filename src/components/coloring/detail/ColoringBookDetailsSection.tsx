import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import type { ColoringBookMetadataItem } from './coloringBookDetailData';

export const BookFields = ({
  items,
  onEdit,
}: {
  items: ColoringBookMetadataItem[];
  onEdit: () => void;
}) => (
  <dl className="space-y-1">
    {items.map(item => (
      <div key={item.label} className="flex items-baseline justify-between gap-3 py-1 text-sm">
        <dt className="text-muted-foreground shrink-0">{item.label}</dt>
        <dd className="min-w-0 text-right break-words">
          {item.value !== undefined && item.value !== null && item.value !== '' ? (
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
              className="h-auto p-0 pointer-coarse:min-h-11"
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
);

export const ColoringBookDetailsSection = ({
  items,
  dates,
  onEdit,
  showHeading = true,
}: {
  items: ColoringBookMetadataItem[];
  dates?: ColoringBookMetadataItem[];
  onEdit: () => void;
  showHeading?: boolean;
}) => (
  <section className="space-y-3">
    {showHeading && <SectionHeading>About this book</SectionHeading>}
    <BookFields items={items} onEdit={onEdit} />
    {dates?.length ? (
      <div>
        <SectionHeading as="h3">Dates</SectionHeading>
        <BookFields items={dates} onEdit={onEdit} />
      </div>
    ) : null}
  </section>
);
