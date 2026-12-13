import { betaSite } from '@/constants/betaSite';
import { cn } from '@/lib/utils';

export function SiteWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5 whitespace-nowrap',
        betaSite && 'lg:max-xl:flex-col lg:max-xl:items-start lg:max-xl:gap-0',
        betaSite && compact && 'max-[400px]:flex-col max-[400px]:items-start max-[400px]:gap-0'
      )}
    >
      <span
        className={cn(
          'font-handwritten text-foreground text-2xl',
          compact && 'max-sm:text-xl',
          betaSite && 'lg:max-xl:leading-6',
          betaSite && compact && 'max-[400px]:leading-5'
        )}
      >
        Organized Glitter
      </span>
      {betaSite && (
        <span className="border-primary/30 bg-primary/14 text-foreground rounded-lg border px-[7px] text-[13px] leading-[19px] font-bold lg:max-xl:px-1.5 lg:max-xl:text-xs">
          Beta
        </span>
      )}
    </span>
  );
}
