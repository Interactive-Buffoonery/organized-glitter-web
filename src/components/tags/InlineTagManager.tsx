import { notify } from '@/lib/notifications';
import { useState, useEffect, useCallback, useEffectEvent, useRef } from 'react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Plus, Hash } from 'lucide-react';
import { TagBadge } from './TagBadge';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { TagService } from '@/services/pocketbase/tags.service';
import { Tag } from '@/types/tag';
import { createTagOrReuseMatch, findTagByName } from '@/utils/tagNames';

import { cn } from '@/lib/utils';
import { logger } from '@/utils/logger';
import { useProjectTagMutation } from '@/hooks/mutations/useProjectTagMutation';

const EMPTY_INITIAL_TAGS: Tag[] = [];

interface TagChanges {
  confirmed: boolean;
  pending: number;
}

interface InlineTagManagerProps {
  projectId?: string | null | undefined;
  initialTags?: Tag[];
  onTagsChange?: (tags: Tag[]) => void;
  className?: string;
  maxTags?: number;
}

export function InlineTagManager({
  projectId,
  initialTags = EMPTY_INITIAL_TAGS,
  onTagsChange,
  className,
  maxTags = 10,
}: InlineTagManagerProps) {
  const changeTag = useProjectTagMutation(projectId);
  const [projectTags, setProjectTags] = useState<Tag[]>(initialTags);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const latestAction = useRef(0);
  const searchRevision = useRef(0);
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Define loadAvailableTags before using it in useEffect
  const loadAvailableTags = useEffectEvent(async () => {
    const session = captureSessionIdentity();
    const revision = searchRevision.current;
    try {
      const response = await TagService.getUserTags({ search: searchQuery });
      if (!isCurrentSessionIdentity(session) || revision !== searchRevision.current) return;
      if (response.status === 'success') {
        setAvailableTags(response.data);
      } else {
        // Handle service-level errors (response.status === 'error')
        notify({
          kind: 'error',
          title: 'Tag load failed',
          description: response.error?.message || 'Failed to load tags. Please try again.',
        });
        // Don't clear existing availableTags state to preserve previous suggestions
      }
    } catch (error) {
      if (!isCurrentSessionIdentity(session) || revision !== searchRevision.current) return;
      // Handle unexpected errors (network issues, etc.)
      logger.error('Error loading available tags:', { error });
      notify({
        kind: 'error',
        title: 'Tag load failed',
        description: 'Failed to load tags. Please try again.',
      });
      // Don't clear existing availableTags state to preserve previous suggestions
    }
  });

  // Bubble tag changes up to the parent via a stable ref to onTagsChange.
  // Calling onTagsChange from a useEffect keyed on `projectTags` + `onTagsChange`
  // creates an infinite feedback loop under React 19 when the parent derives
  // `onTagsChange` from an unstable closure: every bubble re-renders the parent,
  // which re-creates onTagsChange, which re-fires the effect. Instead, route
  // each mutation through a helper that updates local state AND notifies the
  // parent exactly once.
  //
  // The helper takes an already-resolved next array (not a state updater) so
  // that the parent notification stays outside the setState callback. State
  // updater functions can be replayed by React (StrictMode, concurrent
  // rendering), and side effects inside them run once per replay, which
  // would double-fire onTagsChange on every mutation.
  const onTagsChangeRef = useRef(onTagsChange);
  useEffect(() => {
    onTagsChangeRef.current = onTagsChange;
  }, [onTagsChange]);

  const currentTags = useRef(initialTags);
  const tagChanges = useRef(new Map<string, TagChanges>());
  const updateProjectTags = useCallback((nextTags: Tag[]) => {
    currentTags.current = nextTags;
    setProjectTags(nextTags);
    onTagsChangeRef.current?.(nextTags);
  }, []);

  // Load available tags with debouncing
  useEffect(() => {
    if (isOpen) {
      // Clear existing timeout
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }

      // Set new timeout for debounced search
      debounceTimeoutRef.current = setTimeout(
        () => {
          loadAvailableTags();
        },
        searchQuery ? 300 : 0
      ); // 300ms delay for search, immediate for initial load
    }

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useEffectEvent callbacks are intentionally omitted from dependencies.
  }, [isOpen, searchQuery]);

  // Filter suggestions (exclude already selected tags)
  const suggestions = availableTags.filter(tag => !projectTags.some(pt => pt.id === tag.id));

  const persistTagChange = async (
    action: 'add' | 'remove',
    tagId: string,
    rollback: () => void
  ) => {
    const session = captureSessionIdentity();
    const key = JSON.stringify([session.epoch, projectId, tagId]);
    const changes = tagChanges.current.get(key) ?? { confirmed: action === 'remove', pending: 0 };
    changes.pending++;
    tagChanges.current.set(key, changes);
    try {
      const response = await changeTag({ action, tagId });
      if (!isCurrentSessionIdentity(session)) return;
      if (response.status === 'error') throw response.error;
      changes.confirmed = action === 'add';
    } catch (error) {
      if (!isCurrentSessionIdentity(session)) return;
      if (changes.pending > 1 || changes.confirmed === (action === 'add')) return;
      logger.error('Error updating project tag:', { action, error });
      rollback();
      notify({
        kind: 'error',
        title: action === 'add' ? 'Failed to add tag' : 'Failed to remove tag',
        description:
          action === 'add'
            ? 'The tag was not added. Please try again.'
            : 'The tag was not removed. Please try again.',
      });
    } finally {
      changes.pending--;
      if (!changes.pending) tagChanges.current.delete(key);
    }
  };

  const startTagAction = () => {
    const action = ++latestAction.current;
    const session = captureSessionIdentity();
    const revision = searchRevision.current;
    setIsLoading(true);
    return (result?: 'close' | void) => {
      if (latestAction.current !== action) return;
      setIsLoading(false);
      if (
        result === 'close' &&
        isCurrentSessionIdentity(session) &&
        revision === searchRevision.current
      ) {
        setSearchQuery('');
        setIsOpen(false);
      }
    };
  };

  const handleAddTag = async (tag: Tag): Promise<'close' | void> => {
    if (currentTags.current.some(item => item.id === tag.id)) return;
    if (currentTags.current.length >= maxTags) {
      notify({
        kind: 'error',
        title: 'Tag limit reached',
        description: `You can add up to ${maxTags} tags per project.`,
      });
      return;
    }

    const undoAdd = () => updateProjectTags(currentTags.current.filter(item => item.id !== tag.id));
    updateProjectTags([...currentTags.current, tag]);

    if (projectId) await persistTagChange('add', tag.id, undoAdd);

    return 'close';
  };

  const handleCreateAndAddTag = async () => {
    if (!searchQuery.trim()) return;

    // Prevent multiple rapid calls
    if (isCreating) {
      return;
    }

    // Check character limit (100 characters max as per database constraint)
    if (searchQuery.trim().length > 100) {
      notify({
        kind: 'error',
        title: 'Tag name too long',
        description: 'Tag names must be 100 characters or less.',
      });
      return;
    }

    // Check if tag name already exists in current project tags (case-insensitive)
    const trimmedQuery = searchQuery.trim();
    const existsInProject = Boolean(findTagByName(projectTags, trimmedQuery));

    if (existsInProject) {
      notify({
        kind: 'error',
        title: 'Tag already added',
        description: 'This tag is already added to the project.',
      });
      setSearchQuery('');
      setIsOpen(false);
      return;
    }

    const session = captureSessionIdentity();
    setIsCreating(true);
    const finish = startTagAction();
    let result: 'close' | void = undefined;
    try {
      // PocketBase ~ only folds ASCII case, so match against the full list.
      const existing = await TagService.getUserTags();
      if (!isCurrentSessionIdentity(session)) return;
      const match =
        existing.status === 'success' ? findTagByName(existing.data, trimmedQuery) : null;
      if (match) {
        result = await handleAddTag(match);
        return;
      }

      const createResponse = await createTagOrReuseMatch(
        trimmedQuery,
        () => TagService.createTag({ name: trimmedQuery, color: '#14b8a6' }),
        async () => (isCurrentSessionIdentity(session) ? TagService.getUserTags() : existing)
      );

      if (!isCurrentSessionIdentity(session)) return;
      if (createResponse.status === 'success') {
        result = await handleAddTag(createResponse.data);
      } else {
        notify({
          kind: 'error',
          title: 'Tag creation failed',
          description: createResponse.error?.message || 'Failed to create tag. Please try again.',
        });
      }
    } finally {
      finish(result);
      setIsCreating(false);
    }
  };

  const handleSelectTag = async (tag: Tag) => {
    const finish = startTagAction();
    let result: 'close' | void = undefined;
    try {
      result = await handleAddTag(tag);
    } finally {
      finish(result);
    }
  };

  const handleRemoveTag = async (tagToRemove: Tag) => {
    const index = currentTags.current.findIndex(tag => tag.id === tagToRemove.id);
    if (index < 0) return;

    const undoRemoval = () => {
      const tags = currentTags.current;
      if (tags.some(tag => tag.id === tagToRemove.id)) return;
      updateProjectTags([...tags.slice(0, index), tagToRemove, ...tags.slice(index)]);
    };
    updateProjectTags(currentTags.current.filter(tag => tag.id !== tagToRemove.id));

    const finish = startTagAction();
    try {
      if (projectId) await persistTagChange('remove', tagToRemove.id, undoRemoval);
    } finally {
      finish();
    }
  };

  return (
    <div className={cn('space-y-2', className)}>
      {/* Current Tags */}
      {projectTags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {projectTags.map((tag, index) => (
            <TagBadge
              key={tag?.id || `temp-tag-${index}`}
              tag={tag}
              removable
              onRemove={() => handleRemoveTag(tag)}
            />
          ))}
        </div>
      )}

      {/* Add Tag Interface */}
      <Popover
        open={isOpen}
        onOpenChange={open => {
          searchRevision.current++;
          setIsOpen(open);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-muted-foreground h-8 border-dashed text-xs"
            disabled={isLoading || projectTags.length >= maxTags}
          >
            <Plus className="mr-1 size-3" />
            Add tag
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-0" align="start">
          <Command>
            <div className="relative">
              <CommandInput
                placeholder="Search or create tags..."
                value={searchQuery}
                onValueChange={value => {
                  searchRevision.current++;
                  setSearchQuery(value);
                }}
                onKeyDown={e => {
                  // Prevent the popover from closing when space is pressed
                  if (e.key === ' ') {
                    e.stopPropagation();
                  }
                }}
              />

              {/* Character count indicator */}
              {searchQuery.length > 0 && (
                <div
                  className={`absolute top-1/2 right-2 -translate-y-1/2 transform text-xs ${
                    searchQuery.length > 100 ? 'text-destructive-text' : 'text-muted-foreground'
                  }`}
                >
                  {searchQuery.length}/100
                </div>
              )}
            </div>
            <CommandList>
              {suggestions.length > 0 && (
                <CommandGroup heading="Existing tags">
                  {suggestions.map(tag => (
                    <CommandItem
                      key={tag.id}
                      value={tag.name}
                      onSelect={() => handleSelectTag(tag)}
                      className="flex cursor-pointer items-center gap-2"
                    >
                      <div className="size-3 rounded-full" style={{ backgroundColor: tag.color }} />

                      {tag.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {searchQuery.trim() && !findTagByName(suggestions, searchQuery) && (
                <CommandGroup heading="Create new">
                  <CommandItem
                    key="create-new-tag-command-item"
                    onSelect={handleCreateAndAddTag}
                    className={`flex cursor-pointer items-center gap-2 ${
                      searchQuery.trim().length > 100 || isCreating
                        ? 'cursor-not-allowed opacity-50'
                        : ''
                    }`}
                    disabled={searchQuery.trim().length > 100 || isCreating}
                  >
                    <Hash className="size-3" />
                    <span className="truncate">
                      Create "
                      {searchQuery.trim().length > 20
                        ? searchQuery.trim().substring(0, 20) + '...'
                        : searchQuery.trim()}
                      "
                    </span>
                    {searchQuery.trim().length > 100 && (
                      <span className="text-destructive-text ml-auto text-xs">Too long</span>
                    )}
                  </CommandItem>
                </CommandGroup>
              )}

              {suggestions.length === 0 && !searchQuery.trim() && (
                <CommandEmpty>No tags found. Start typing to create one.</CommandEmpty>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
