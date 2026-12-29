import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface EditorHeadingProps {
  title: ReactNode;
  disabled: boolean;
  onBack: () => void;
}

export function EditorHeading({ title, disabled, onBack }: EditorHeadingProps) {
  return (
    <div className="min-w-0">
      <div className="mb-6">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          disabled={disabled}
          className="gap-1.5"
        >
          <ChevronLeft className="size-4" />
          Back
        </Button>
      </div>
      <h1 className="text-foreground mt-3 truncate text-3xl leading-tight font-semibold tracking-tight md:text-4xl">
        {title}
      </h1>
    </div>
  );
}
