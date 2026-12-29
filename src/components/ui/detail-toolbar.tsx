import type { ReactNode } from 'react';
import { useBodyClass } from '@/hooks/useBodyClass';

/** Sticky action row that shares one backdrop with the site header once scrolled. */
export function DetailToolbar({ children }: { children: ReactNode }) {
  useBodyClass('has-detail-toolbar');
  return (
    <div className="palette-sticky-row detail-toolbar bg-background/85 sticky top-[var(--site-header-total-height)] z-20 backdrop-blur-md transition-colors duration-200">
      {children}
    </div>
  );
}
