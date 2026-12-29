import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { TagBadge } from '@/components/tags/TagBadge';
import { TAG_NAME_MAX_LENGTH } from '@/components/tags/tagNameValidation';
import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { CollectionDialog } from '@/features/collections/CollectionControls';
import { useColoringTagsForUser } from '@/hooks/queries/coloring/useColoringTags';
import { useLibraryCollectionMutation } from '@/hooks/mutations/useLibraryCollectionMutation';
import { queryKeys } from '@/hooks/queries/queryKeys';
import {
  addPageTags,
  pageTagLinks,
  removePageTag,
} from '@/services/pocketbase/libraryCollections.service';
import { ColoringTagService } from '@/services/pocketbase/coloringTags.service';
import { createTagOrReuseMatch, findTagByName } from '@/utils/tagNames';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { isServiceResponseError } from '@/types/shared';

const linksKey = (user: string, page?: string) => [
  ...queryKeys.coloring.tags.all,
  'pages',
  user,
  ...(page ? [page] : []),
];

export function PageTags({ user, page }: { user: string; page: string }) {
  const tags = useColoringTagsForUser(user);
  const links = useQuery({
    queryKey: linksKey(user, page),
    queryFn: ({ signal }) => pageTagLinks(user, page, signal),
  });
  const [open, setOpen] = useState(false);
  const mutation = useLibraryCollectionMutation<void>();
  const client = useQueryClient();
  return (
    <section className="space-y-2">
      <SectionHeading>Tags</SectionHeading>
      <div className="flex flex-wrap items-center gap-2">
        {links.data?.map(link => {
          const tag = tags.data?.find(item => item.id === link.tag);
          return (
            tag && (
              <TagBadge
                key={link.id}
                tag={tag}
                removable
                disabled={mutation.isPending}
                onRemove={() =>
                  mutation.mutate(async () => {
                    await removePageTag(user, link.id);
                    await client.invalidateQueries({ queryKey: queryKeys.coloring.tags.stats() });
                    await client.invalidateQueries({ queryKey: linksKey(user, page) });
                  })
                }
              />
            )
          );
        })}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="border-dashed"
          disabled={links.isPending || links.isError || mutation.isPending}
          onClick={() => setOpen(true)}
        >
          <Plus aria-hidden /> Add tag
        </Button>
      </div>
      {(links.isError || tags.isError) && <p role="alert">Couldn’t load page tags.</p>}
      {mutation.isError && <p role="alert">Couldn’t remove tag. Try again.</p>}
      {open && (
        <PageTagPicker
          user={user}
          pages={[page]}
          assigned={links.data?.map(link => link.tag)}
          onClose={() => setOpen(false)}
          onSaved={() => setOpen(false)}
        />
      )}
    </section>
  );
}

export function PageTagPicker({
  user,
  pages,
  assigned,
  onClose,
  onSaved,
}: {
  user: string;
  pages: string[];
  assigned?: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const tags = useColoringTagsForUser(user);
  const client = useQueryClient();
  const mutation = useLibraryCollectionMutation<void>();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const name = search.trim();
  const bulk = !assigned;
  const choices = tags.data?.filter(
    tag => !assigned?.includes(tag.id) && tag.name.toLowerCase().includes(name.toLowerCase())
  );
  const toggle = (id: string) =>
    setSelected(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    );
  function save(ids: string[], create = false) {
    const session = captureSessionIdentity();
    mutation.mutate(
      async () => {
        if (session.accountId !== user || !isCurrentSessionIdentity(session))
          throw new Error('Account changed');
        if (create) {
          const result = await createTagOrReuseMatch(
            name,
            () => ColoringTagService.createColoringTag({ name }),
            () => ColoringTagService.listColoringTags()
          );
          if (isServiceResponseError(result)) throw result.error;
          if (!isCurrentSessionIdentity(session)) throw new Error('Account changed');
          await client.invalidateQueries({ queryKey: queryKeys.coloring.tags.list(user) });
          if (!isCurrentSessionIdentity(session)) throw new Error('Account changed');
          if (bulk) {
            setSelected(current => Array.from(new Set([...current, result.data.id])));
            setSearch('');
            return;
          }
          ids = [result.data.id];
        }
        await addPageTags(user, pages, ids);
        await client.invalidateQueries({ queryKey: queryKeys.coloring.tags.stats() });
        await client.invalidateQueries({ queryKey: linksKey(user) });
      },
      {
        onSuccess: () => {
          if (!(bulk && create) && isCurrentSessionIdentity(session)) onSaved();
        },
      }
    );
  }
  return (
    <CollectionDialog
      title={bulk ? 'Add tags' : 'Add tag'}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      <Input
        aria-label="Search or create tags"
        placeholder="Search or create tags"
        maxLength={TAG_NAME_MAX_LENGTH}
        value={search}
        disabled={mutation.isPending}
        onChange={event => setSearch(event.target.value)}
      />
      <div className="max-h-[40dvh] overflow-y-auto">
        {tags.isError && <p role="alert">Couldn’t load tags.</p>}
        {tags.isPending && <p role="status">Loading tags…</p>}
        {choices?.map(tag =>
          bulk ? (
            <label
              htmlFor={'page-tag-' + tag.id}
              key={tag.id}
              className="flex min-h-11 items-center gap-2"
            >
              <Checkbox
                id={'page-tag-' + tag.id}
                checked={selected.includes(tag.id)}
                disabled={mutation.isPending}
                onCheckedChange={() => toggle(tag.id)}
              />
              <TagBadge tag={tag} />
            </label>
          ) : (
            <Button
              key={tag.id}
              type="button"
              className="flex min-h-11 w-full justify-start"
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => save([tag.id])}
            >
              <TagBadge tag={tag} />
            </Button>
          )
        )}
        {name && tags.data && !findTagByName(tags.data, name) && (
          <Button
            type="button"
            variant="ghost"
            className="h-auto min-h-11 w-full justify-start wrap-anywhere whitespace-normal"
            disabled={mutation.isPending}
            onClick={() => save([], true)}
          >
            <Plus aria-hidden />
            Create “{name}”
          </Button>
        )}
      </div>
      {mutation.isError && <p role="alert">Couldn’t save tags. Try again.</p>}
      {bulk && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={
              !selected.length || mutation.isPending || selected.length * pages.length > 2000
            }
            onClick={() => save(selected)}
          >
            Apply
          </Button>
        </div>
      )}
      {selected.length * pages.length > 2000 && (
        <p role="alert">Choose fewer pages or tags to apply up to 2,000 assignments at once.</p>
      )}
    </CollectionDialog>
  );
}
