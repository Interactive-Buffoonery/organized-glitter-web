import * as React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ImportStep = 1 | 2 | 3 | 'complete';

interface ImportStepRailProps {
  currentStep: ImportStep;
}

const LABELS = ['Select', 'Review', 'Import'];

export function ImportStepRail({ currentStep }: ImportStepRailProps) {
  return (
    <ol aria-label="Import progress" className="flex items-center gap-2 pt-1 text-xs sm:gap-3">
      {LABELS.map((label, index) => {
        const stepNumber = index + 1;
        const isComplete = currentStep === 'complete' || stepNumber < currentStep;
        const isCurrent = stepNumber === currentStep;
        const isFuture = !isComplete && !isCurrent;

        return (
          <React.Fragment key={label}>
            <li
              aria-current={isCurrent ? 'step' : undefined}
              className="flex flex-col items-center gap-1 min-[400px]:flex-row min-[400px]:gap-1.5"
            >
              <span
                aria-hidden
                className={cn(
                  'inline-flex size-5 items-center justify-center rounded-full border text-[10px] font-semibold tabular-nums transition-colors',
                  isComplete && 'border-primary bg-primary text-primary-foreground',
                  isCurrent && 'border-primary text-primary ring-primary/25 bg-transparent ring-2',
                  isFuture && 'border-border text-muted-foreground/70 bg-transparent'
                )}
              >
                {isComplete ? (
                  <Check className="size-3" aria-label="completed" />
                ) : (
                  <span>{stepNumber}</span>
                )}
              </span>
              <span
                className={cn(
                  'font-medium transition-colors',
                  'text-[10px] sm:text-xs',
                  isComplete && 'text-primary',
                  isCurrent && 'text-foreground',
                  isFuture && 'text-muted-foreground/70'
                )}
              >
                {label}
              </span>
            </li>
            {index < LABELS.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  'bg-border relative h-px flex-1 overflow-hidden rounded-sm',
                  'min-w-0 min-[400px]:min-w-[12px] sm:min-w-[24px]'
                )}
              >
                <span
                  className={cn(
                    'bg-primary absolute inset-y-0 left-0 transition-[width] duration-300 ease-out',
                    isComplete ? 'w-full' : 'w-0'
                  )}
                />
              </span>
            )}
          </React.Fragment>
        );
      })}
    </ol>
  );
}
