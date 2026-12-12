import { SectionHeading } from '@/components/shared/Section';
import { DetailFields, hasValue, type DetailFieldItem } from '@/components/shared/DetailFields';

export const ColoringBookDetailsSection = ({
  items,
  dates = [],
  onEdit,
  showHeading = true,
}: {
  items: DetailFieldItem[];
  dates?: DetailFieldItem[];
  onEdit: () => void;
  showHeading?: boolean;
}) => {
  const hasDates = dates.some(hasValue);
  return (
    <section className="space-y-3">
      {showHeading && <SectionHeading>About this book</SectionHeading>}
      <DetailFields items={items} onEdit={onEdit} showEmptyAction={!hasDates} />
      {dates.length ? (
        <div className={hasDates ? undefined : 'pointer-coarse:hidden'}>
          <SectionHeading as="h3">Dates</SectionHeading>
          <DetailFields items={dates} onEdit={onEdit} showEmptyAction={false} />
        </div>
      ) : null}
    </section>
  );
};
