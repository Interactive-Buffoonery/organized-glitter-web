import { cn } from '@/lib/utils';

export default function StatusDot({
  dotClassName,
  className,
}: {
  dotClassName: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('size-2.5 shrink-0 rounded-full', dotClassName, className)}
    />
  );
}
