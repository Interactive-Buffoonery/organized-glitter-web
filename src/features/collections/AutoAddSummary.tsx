import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Grid3x3, Highlighter } from 'lucide-react';
import { TagBadge } from '@/components/tags/TagBadge';
import { useColoringTagsForUser } from '@/hooks/queries/coloring/useColoringTags';
import { tagsOptions } from '@/hooks/queries/shared/queryOptionsFactory';
import type { LibraryCollection } from '@/services/pocketbase/libraryCollections.service';

export function AutoAddSummary({
  user,
  collection,
}: {
  user: string;
  collection: LibraryCollection;
}) {
  const kits = useQuery({ ...tagsOptions(user), enabled: !!collection.auto_project_tag });
  const pages = useColoringTagsForUser(user, !!collection.auto_page_tag);
  const rules = (
    [
      [collection.auto_project_tag, 'Kits', Grid3x3, kits],
      [collection.auto_page_tag, 'Pages', Highlighter, pages],
    ] as const
  )
    .filter(([id]) => id)
    .map(([id, label, Icon, query]) => ({
      label,
      Icon,
      tag: query.data?.find(t => t.id === id),
      fallback: query.isLoading
        ? 'Loading…'
        : query.isError
          ? 'Couldn’t load tag'
          : 'Unavailable tag',
    }));
  return (
    <details className="group w-full max-w-lg text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
        <span className="shrink-0">Auto-add</span>
        <div className="flex min-w-0 flex-wrap gap-1.5 group-open:hidden">
          {rules.map(({ label, Icon, tag, fallback }) => (
            <div key={label} className="inline-flex max-w-full items-center gap-1">
              <span className="sr-only">{label}: </span>
              {tag ? (
                <TagBadge tag={tag} icon={<Icon aria-hidden className="size-4 shrink-0" />} />
              ) : (
                <>
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {fallback}
                </>
              )}
            </div>
          ))}
        </div>
        <ChevronDown className="ml-auto size-4 shrink-0 group-open:rotate-180" aria-hidden />
      </summary>
      <dl className="space-y-2">
        {rules.map(({ label, Icon, tag, fallback }) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="flex items-center gap-2">
              <Icon aria-hidden className="size-4" />
              {label}
            </dt>
            <dd className="text-right font-semibold wrap-anywhere">{tag?.name ?? fallback}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
