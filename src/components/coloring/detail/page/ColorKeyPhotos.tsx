import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import { useColorReference } from '@/hooks/queries/coloring/useColorReference';
import type { ColorReferenceKind } from '@/services/pocketbase/colorReferences.service';
import { ColorReferenceSection } from './ColorReferenceSection';

const TABS = [
  { kind: 'strip', label: 'Color strip' },
  { kind: 'swatch', label: 'Swatches' },
] as const;

/** Color strip and swatch photos for a page, one kind at a time. */
export function ColorKeyPhotos({
  pageId,
  initialKind,
}: {
  pageId: string;
  initialKind?: ColorReferenceKind;
}) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <ColorKeyPhotoTabs
      key={`${user.id}:${pageId}`}
      pageId={pageId}
      userId={user.id}
      initialKind={initialKind}
    />
  );
}

function ColorKeyPhotoTabs({
  pageId,
  userId,
  initialKind,
}: {
  pageId: string;
  userId: string;
  initialKind?: ColorReferenceKind;
}) {
  const strip = useColorReference(pageId, userId, 'strip');
  const swatch = useColorReference(pageId, userId, 'swatch');
  const counts: Record<ColorReferenceKind, number> = {
    strip: strip.data?.photos.length ?? 0,
    swatch: swatch.data?.photos.length ?? 0,
  };
  // Choose once both kinds load (or wait offline), then keep the tab so later
  // count changes never unmount an editor the user is working in.
  const [selected, setSelected] = useState<ColorReferenceKind | null>(initialKind ?? null);
  const settled = [strip, swatch].every(q => !q.isPending || q.fetchStatus === 'paused');
  if (!selected && settled) {
    setSelected(counts.swatch ? 'swatch' : 'strip');
  }
  if (!selected) return <p role="status">Loading photos…</p>;
  return (
    <Tabs value={selected} onValueChange={value => setSelected(value as ColorReferenceKind)}>
      <TabsList aria-label="Color key photos" className="grid w-full grid-cols-2">
        {TABS.map(({ kind, label }) => (
          <TabsTrigger key={kind} value={kind} className="group h-11">
            {label}
            {counts[kind] ? (
              <>
                <span
                  aria-hidden="true"
                  className="bg-card ring-border group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground min-w-5 rounded-full px-1.5 text-xs leading-5 tabular-nums ring-1 group-data-[state=active]:ring-0"
                >
                  {counts[kind]}
                </span>
                <span className="sr-only">
                  , {counts[kind]} {counts[kind] === 1 ? 'photo' : 'photos'}
                </span>
              </>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>
      {TABS.map(({ kind, label }) => (
        <TabsContent
          key={kind}
          value={kind}
          aria-label={label}
          forceMount
          hidden={kind !== selected}
          className="mt-3"
        >
          <ColorReferenceSection pageId={pageId} kind={kind} />
        </TabsContent>
      ))}
    </Tabs>
  );
}
