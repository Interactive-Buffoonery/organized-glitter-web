import type { ReactNode } from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export function ColoringBookDisclosure({
  title,
  summary,
  summaryBelow = false,
  children,
}: {
  title: string;
  summary: string;
  summaryBelow?: boolean;
  children: ReactNode;
}) {
  const compact = useIsMobile();
  if (!compact) return <>{children}</>;
  return (
    <Accordion type="single" collapsible className="min-w-0">
      <AccordionItem value={title}>
        <AccordionTrigger
          type="button"
          className={cn(
            'min-h-11 min-w-0 font-sans text-sm',
            summaryBelow &&
              'group grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 [&>svg]:col-start-2 [&>svg]:row-start-1'
          )}
        >
          <span className="shrink-0">{title}</span>
          <span
            className={cn(
              'text-muted-foreground min-w-0 truncate text-xs font-normal',
              summaryBelow ? 'col-span-2 row-start-2 group-data-[state=open]:hidden' : 'ml-auto'
            )}
          >
            {summary}
          </span>
        </AccordionTrigger>
        <AccordionContent>{children}</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
