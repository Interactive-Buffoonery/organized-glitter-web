import { useQuery } from '@tanstack/react-query';
import { tagsOptions } from '@/hooks/queries/shared/queryOptionsFactory';
import { useColoringTagsForUser } from '@/hooks/queries/coloring/useColoringTags';
import {
  previewCollectionRules,
  type LibraryCollection,
  type CollectionMetadata,
} from '@/services/pocketbase/libraryCollections.service';
import { countUnit } from '@/utils/countUnit';

export function CollectionRules({
  user,
  collection,
  draft,
  change,
}: {
  user: string;
  collection?: LibraryCollection;
  draft: CollectionMetadata;
  change: (key: keyof CollectionMetadata, value: string) => void;
}) {
  const kits = useQuery(tagsOptions(user));
  const pages = useColoringTagsForUser(user);
  const project =
    draft.auto_project_tag === collection?.auto_project_tag ? '' : draft.auto_project_tag || '';
  const page = draft.auto_page_tag === collection?.auto_page_tag ? '' : draft.auto_page_tag || '';
  const parent = collection?.id || '';
  const active = !!(page || project);
  const preview = useQuery({
    queryKey: ['libraryCollections', user, 'preview', parent, project, page],
    queryFn: ({ signal }) => previewCollectionRules(user, parent, project, page, signal),
    enabled: active,
    staleTime: 0,
  });
  const counts = preview.data;
  const summary =
    counts &&
    [
      counts.kits && `${counts.kits} ${countUnit(counts.kits, 'kit')}`,
      counts.pages && `${counts.pages} ${countUnit(counts.pages, 'page')}`,
    ]
      .filter(Boolean)
      .join(' and ');
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-2 font-semibold">Auto-add by tag</legend>
      {(
        [
          ['auto_project_tag', 'Diamond painting kits', kits],
          ['auto_page_tag', 'Coloring pages', pages],
        ] as const
      ).map(([field, label, query]) => (
        <label key={field} className="grid min-w-0 gap-1 text-sm">
          {label}
          <select
            className="bg-background border-input h-11 w-full min-w-0 rounded-md border px-3"
            value={draft[field] ?? ''}
            onChange={event => change(field, event.target.value)}
          >
            <option value="">Off</option>
            {draft[field] && !query.data?.some(tag => tag.id === draft[field]) && (
              <option value={draft[field]}>
                {query.isLoading ? 'Loading…' : 'Unavailable tag'}
              </option>
            )}
            {query.data?.map(tag => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
          {query.isError && <span role="alert">Couldn’t load tags.</span>}
        </label>
      ))}
      <p className="text-muted-foreground text-sm">Book tags won’t add pages.</p>
      {active && (
        <p className="text-sm" role="status">
          {preview.isError
            ? 'Couldn’t count matches.'
            : !counts
              ? 'Counting matches…'
              : (summary ? 'This will add ' + summary + ' now. ' : '') +
                'Future matches will be added automatically.'}
        </p>
      )}
    </fieldset>
  );
}
