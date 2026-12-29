import type { Ref } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';

interface HomeLoadFailureProps {
  headingRef?: Ref<HTMLHeadingElement>;
  onRetry: () => void;
}

export function HomeLoadFailure({ headingRef, onRetry }: HomeLoadFailureProps) {
  const { user } = useAuth();

  return (
    <div className="px-4 pt-32 pb-20 text-center sm:pt-20">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-handwritten mb-4 text-3xl leading-tight md:text-4xl"
      >
        Home didn’t load
      </h1>
      <div className="flex flex-wrap justify-center gap-2">
        {user ? (
          <>
            <Button type="button" onClick={onRetry}>
              Try again
            </Button>
            <Button asChild variant="secondary">
              <a href="/dashboard">Go to Library</a>
            </Button>
          </>
        ) : (
          <Button asChild>
            <a href="/login">Sign in</a>
          </Button>
        )}
      </div>
    </div>
  );
}
