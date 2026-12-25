import { Link } from 'react-router-dom';
import { ExternalLink, Pin, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  RANDOMIZER_MODE_LABELS,
  type RandomizerMode,
  type RandomizerNextUpPreferences,
} from '@/types/randomizer';

type RandomizerNextUpPanelProps = {
  preferences: RandomizerNextUpPreferences;
  activeMode: RandomizerMode;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  onClear: (mode: RandomizerMode) => void | Promise<void>;
  isSaving?: boolean;
};

function isModeEnabled(mode: RandomizerMode, canUseDiamond: boolean, canUseColoring: boolean) {
  if (mode === 'diamond') return canUseDiamond;
  return canUseColoring;
}

export function RandomizerNextUpPanel({
  preferences,
  activeMode,
  canUseDiamond,
  canUseColoring,
  onClear,
  isSaving = false,
}: RandomizerNextUpPanelProps) {
  const activeTarget = isModeEnabled(activeMode, canUseDiamond, canUseColoring)
    ? preferences.targets[activeMode]
    : undefined;

  return (
    <section className="border-border/60 border-y py-3">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Pin className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-foreground text-sm font-semibold">Next up</p>
            {activeTarget ? (
              <p className="text-muted-foreground truncate text-xs">{activeTarget.title}</p>
            ) : (
              <p className="text-muted-foreground text-xs italic">
                Run the randomizer and save a choice. It will appear here.
              </p>
            )}
          </div>
        </div>
        {activeTarget && (
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon-sm" asChild>
              <Link to={activeTarget.href} aria-label={`View ${activeTarget.title}`}>
                <ExternalLink className="size-4" />
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onClear(activeMode)}
              disabled={isSaving}
              aria-label={`Clear next up for ${RANDOMIZER_MODE_LABELS[activeMode]}`}
            >
              <X className="size-4" />
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
