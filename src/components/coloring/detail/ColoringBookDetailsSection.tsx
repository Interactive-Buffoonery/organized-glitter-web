import { SectionHeading } from '@/components/shared/Section';
import { hasValue } from '@/components/shared/detailFieldValues';
import { DetailFields, type DetailFieldItem } from '@/components/shared/DetailFields';

export const ColoringBookDetailsSection = ({
  items,
  dates = [],
  onEdit,
}: {
  items: DetailFieldItem[];
  dates?: DetailFieldItem[];
  onEdit: () => void;
}) => {
  const hasDates = dates.some(hasValue);
  return (
    <section className="space-y-3">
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
