import { cn } from '@/lib/utils';

export function LoadingSpinner({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={cn(
        'border-primary size-8 animate-spin rounded-full border-b-2 motion-reduce:animate-none',
        className
      )}
      aria-hidden="true"
    />
  );
}
