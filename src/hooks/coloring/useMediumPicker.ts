import { useMemo, useRef, useState } from 'react';
import { mediumCopy } from '@/components/coloring/mediums/mediumCopy';
import type { UseColoringPageMediumSelectionResult } from '@/hooks/coloring/useColoringPageMediumSelection';
import { useCreateColoringMedium } from '@/hooks/mutations/coloring/useColoringMediumMutations';
import { useColoringMediumUsage } from '@/hooks/queries/coloring/useColoringMediumUsage';
import { useAuth } from '@/hooks/useAuth';
import { notify } from '@/lib/notifications';
import {
  ColoringMediumTypeOptions,
  type ColoringMediumFormValues,
  type ColoringMediumRecord,
  type ColoringMediumType,
} from '@/types/coloringMedium';

const SUGGESTION_COUNT = 5;

export interface MediumPickerSection {
  id: 'selected' | ColoringMediumType;
  items: ColoringMediumRecord[];
}

const byName = (left: ColoringMediumRecord, right: ColoringMediumRecord) =>
  left.name.localeCompare(right.name);

const normalize = (text: string) => text.trim().toLocaleLowerCase();

const KNOWN_TYPES = new Set<string>(Object.values(ColoringMediumTypeOptions));
// A type added by a newer server still needs a home in the list.
const sectionType = (medium: ColoringMediumRecord) =>
  KNOWN_TYPES.has(medium.type) ? medium.type : ColoringMediumTypeOptions.other;

export function useMediumPicker(
  mediums: ColoringMediumRecord[],
  selection: UseColoringPageMediumSelectionResult
) {
  const { user } = useAuth();
  const usage = useColoringMediumUsage(user?.id);
  const createMedium = useCreateColoringMedium();
  const [search, setSearch] = useState('');
  const { selectedMediumIds, toggleMedium } = selection;

  const sorted = useMemo(() => [...mediums].sort(byName), [mediums]);
  const selectedIds = useMemo(() => new Set(selectedMediumIds), [selectedMediumIds]);

  // Once shown, a suggestion keeps its place so chips do not jump as they are ticked.
  const shownIdsRef = useRef<string[]>([]);
  const suggestions = useMemo(() => {
    const counts = usage.data ?? {};
    const mostUsed = usage.isFetched
      ? sorted
          .filter(medium => !selectedIds.has(medium.id))
          .sort((left, right) => (counts[right.id] ?? 0) - (counts[left.id] ?? 0))
          .slice(0, SUGGESTION_COUNT)
      : [];
    const shownIds = shownIdsRef.current;
    for (const id of [...selectedMediumIds, ...mostUsed.map(medium => medium.id)]) {
      if (!shownIds.includes(id)) shownIds.push(id);
    }
    return shownIds.flatMap(id => sorted.find(medium => medium.id === id) ?? []);
  }, [sorted, selectedIds, selectedMediumIds, usage.data, usage.isFetched]);

  const query = normalize(search);
  const matches = useMemo(
    () =>
      sorted.filter(
        medium => normalize(medium.name).includes(query) || normalize(medium.brand).includes(query)
      ),
    [sorted, query]
  );
  const sections = useMemo<MediumPickerSection[]>(
    () =>
      (['selected', ...Object.values(ColoringMediumTypeOptions)] as const)
        .map(id => ({
          id,
          items: matches.filter(medium =>
            id === 'selected'
              ? selectedIds.has(medium.id)
              : !selectedIds.has(medium.id) && sectionType(medium) === id
          ),
        }))
        .filter(section => section.items.length > 0),
    [matches, selectedIds]
  );

  const toggle = (mediumId: string) => void toggleMedium(mediumId, !selectedIds.has(mediumId));

  const add = async (values: ColoringMediumFormValues) => {
    try {
      const medium = await createMedium.mutateAsync(values);
      setSearch('');
      void toggleMedium(medium.id, true);
      return true;
    } catch (error) {
      notify({
        kind: 'error',
        title: mediumCopy.addFailed,
        description: error instanceof Error ? error.message : 'Please try again.',
      });
      return false;
    }
  };

  return {
    search,
    setSearch,
    selectedIds,
    suggestions,
    sections,
    hasMatches: matches.length > 0,
    hasExactMatch: matches.some(medium => normalize(medium.name) === query),
    toggle,
    add,
    isAdding: createMedium.isPending,
    isSaving: selection.isPending,
  };
}

export type MediumPicker = ReturnType<typeof useMediumPicker>;
