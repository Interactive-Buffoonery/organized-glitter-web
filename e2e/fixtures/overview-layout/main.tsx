import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../../../src/contexts/AuthContext';
import { queryClient } from '../../../src/lib/queryClient';
import { HomeActionsProvider } from '../../../src/components/overview/HomeActionsProvider';
import { useHomeActions } from '../../../src/features/overview/useHomeActions';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { PinnedProjects } from '../../../src/components/overview/PinnedProjects';
import { OverviewActivityRow } from '../../../src/components/overview/OverviewActivityRow';
import { OverviewActivityList } from '../../../src/components/overview/OverviewActivityList';
import type { OverviewFeedItem } from '../../../src/services/pocketbase/overview.service';
import '../../../src/index.css';

const items: OverviewFeedItem[] = [
  'Page 1 / NASA: The Universe in Color and Beyond',
  'Page 1 / Smithsonian: A Very Long Natural History Coloring Book',
  'Summer Garden Blooms',
  ...(location.search === '?rotation' ? ['Winter Sky', 'Blue Meadow'] : []),
].map((title, index) => ({
  id: String(index),
  key: String(index),
  kind: 'diamond-project',
  craft: 'diamond',
  title,
  subtitle: 'Layout test project',
  thumbnailUrl: null,
  statusLabel: 'In progress',
  statusTone: 'progress',
  activityLabel: 'Updated today',
  href: `#project-${index}`,
  sortAt: '',
  sortTitle: title,
}));

export function Layout() {
  const actions = useHomeActions('');
  const [extraPin, setExtraPin] = useState(false);
  return (
    <HomeActionsProvider actions={actions}>
      <main className="container mx-auto px-4 py-8">
        <h1>Overview layout fixture</h1>
        {location.search === '?pinned' && (
          <>
            <button type="button" onClick={() => setExtraPin(!extraPin)}>
              Toggle second pin
            </button>
            <PinnedProjects
              items={[
                { ...items[0], key: 'only-pin', title: 'Monarch in the Garden' },
                ...(extraPin ? [items[1]] : []),
              ]}
            />
          </>
        )}
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14">
          <section aria-label="In progress">
            <ul>
              <OverviewActivityRow
                item={{
                  ...items[0],
                  key: 'rainbow',
                  thumbnailUrl: '/apple-touch-icon.png',
                  title: 'Rainbow Mini Dazzles',
                  href: '#rainbow',
                }}
              />
            </ul>
            <OverviewActivityList
              items={items}
              activeCraftFilter="all"
              isLoading={false}
              isError={false}
              onRetry={() => {}}
            />
          </section>
          <aside>Overview sidebar</aside>
        </div>
      </main>
    </HomeActionsProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Layout />
      </AuthProvider>
    </QueryClientProvider>
  </BrowserRouter>
);
