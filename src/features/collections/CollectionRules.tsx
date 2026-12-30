import { useQuery } from '@tanstack/react-query';
import { tagsOptions } from '@/hooks/queries/shared/queryOptionsFactory';
import { useColoringTagsForUser } from '@/hooks/queries/coloring/useColoringTags';
import {
  isBookOnlyTag,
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
  const pageName = pages.data?.find(tag => tag.id === page)?.name;
  const checkBooks = !!page && counts?.pages === 0;
  const bookOnly = useQuery({
    queryKey: ['libraryCollections', user, 'book-only', parent, page],
    queryFn: ({ signal }) => isBookOnlyTag(user, page, parent, signal),
    enabled: checkBooks,
    retry: false,
    staleTime: 0,
  });
  const summary =
    counts &&
    [
      project && `${counts.kits} ${countUnit(counts.kits, 'kit')}`,
      page && `${counts.pages} ${countUnit(counts.pages, 'page')}`,
    ]
      .filter(Boolean)
      .join(' and ');
  const singular = counts && (project ? !page && counts.kits === 1 : counts.pages === 1);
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
      {active && (
        <div className="space-y-1 text-sm wrap-anywhere" role="status">
          {preview.isError ? (
            'Couldn’t count matches.'
          ) : !counts ? (
            'Counting matches…'
          ) : (
            <>
              <p className="font-semibold">
                {parent
                  ? `This will add ${summary} now.`
                  : `${summary} ${singular ? 'matches' : 'match'}`}
              </p>
              {checkBooks &&
              pageName &&
              bookOnly.data &&
              !bookOnly.isFetching &&
              !bookOnly.isError ? (
                <p>
                  Only books have the {pageName} tag. Pages tagged {pageName} will be added
                  automatically.
                </p>
              ) : (
                <p>Future matches will be added automatically.</p>
              )}
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}
