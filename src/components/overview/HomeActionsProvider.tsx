import { useState, type ReactNode } from 'react';
import { HomeActions, type useHomeActions } from '@/features/overview/useHomeActions';
import { QuickLog } from '@/preview/QuickLog';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';
import type { LogMode } from './HomeRowActions';

export function HomeActionsProvider({
  actions,
  children,
}: {
  actions: ReturnType<typeof useHomeActions>;
  children: ReactNode;
}) {
  // Rows can disappear on rotation or move between lists during a refresh.
  const [log, setLog] = useState<{ item: OverviewFeedItem; mode: LogMode } | null>(null);
  return (
    <HomeActions.Provider value={{ ...actions, openLog: (item, mode) => setLog({ item, mode }) }}>
      {children}
      {log && (
        <QuickLog
          item={log.item}
          openPhoto={log.mode === 'photo'}
          close={() => setLog(null)}
          restore={() => {
            const target =
              document.getElementById(`home-more-${log.item.key}`) ??
              document.getElementById('home-toggle-projects') ??
              document.getElementById('main-content');
            target?.focus({ preventScroll: true });
          }}
        />
      )}
    </HomeActions.Provider>
  );
}
