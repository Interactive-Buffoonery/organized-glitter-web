import { Button } from '@/components/ui/button';

export type DetailFieldItem = {
  label: string;
  value?: string | number | false | null | React.ReactElement;
  href?: string;
};

export const hasValue = ({ value }: DetailFieldItem) =>
  value !== undefined && value !== null && value !== '' && value !== false;

export const DetailFields = ({
  items,
  onEdit,
  showEmptyAction = true,
}: {
  items: DetailFieldItem[];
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
