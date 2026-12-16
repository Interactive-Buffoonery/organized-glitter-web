import type { useFilters } from '@/contexts/FilterContext';
import type { useColoringFilters } from '@/contexts/ColoringFilterContext';
import { COLORING_BOOK_STATUS_LABEL, PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';

export interface LibraryFilter {
  key: string;
  label: string;
  remove: () => void;
  status?: boolean;
}

type Option = { id: string; name: string };

function selectedOptions(
  kind: string,
  ids: string[],
  options: Option[],
  update: (remaining: string[]) => void
): LibraryFilter[] {
  return ids.map(id => ({
    key: kind + id,
    label: options.find(option => option.id === id)?.name ?? kind,
    remove: () => update(ids.filter(selected => selected !== id)),
  }));
}

export function projectFilters({
  filters,
  setFilters,
  companies,
  artists,
  tags,
}: Pick<
  ReturnType<typeof useFilters>,
  'filters' | 'setFilters' | 'companies' | 'artists' | 'tags'
>) {
  const chips: LibraryFilter[] = [];
  if (filters.activeStatus !== 'everything')
    chips.push({
      key: 'status',
      status: true,
      label: PROJECT_FILTER_STATUS_LABEL[filters.activeStatus],
      remove: () => setFilters({ activeStatus: 'everything' }),
    });
  if (filters.selectedCompany !== 'all')
    chips.push({
      key: 'company',
      label: companies.find(c => c.id === filters.selectedCompany)?.name ?? 'Company',
      remove: () => setFilters({ selectedCompany: 'all' }),
    });
  if (filters.selectedArtist !== 'all')
    chips.push({
      key: 'artist',
      label: artists.find(a => a.id === filters.selectedArtist)?.name ?? 'Artist',
      remove: () => setFilters({ selectedArtist: 'all' }),
    });
  if (filters.selectedDrillShape !== 'all')
    chips.push({
      key: 'shape',
      label: filters.selectedDrillShape === 'square' ? 'Square' : 'Round',
      remove: () => setFilters({ selectedDrillShape: 'all' }),
    });
  if (filters.selectedYearFinished !== 'all')
    chips.push({
      key: 'year',
      label: 'Finished ' + filters.selectedYearFinished,
      remove: () => setFilters({ selectedYearFinished: 'all' }),
    });
  if (!filters.includeMiniKits)
    chips.push({
      key: 'mini',
      label: 'No mini kits',
      remove: () => setFilters({ includeMiniKits: true }),
    });
  if (filters.activeStatus === 'everything' && filters.includeArchived)
    chips.push({
      key: 'archived',
      label: 'Include archived',
      remove: () => setFilters({ includeArchived: false }),
    });
  if (filters.activeStatus === 'everything' && filters.includeDestashed)
    chips.push({
      key: 'destashed',
      label: 'Include destashed',
      remove: () => setFilters({ includeDestashed: false }),
    });
  return [
    ...chips,
    ...selectedOptions('Tag', filters.selectedTags, tags, selectedTags =>
      setFilters({ selectedTags })
    ),
  ];
}

export function bookFilters({
  filters,
  setFilters,
  publishers,
  illustrators,
  tags,
}: Pick<
  ReturnType<typeof useColoringFilters>,
  'filters' | 'setFilters' | 'publishers' | 'illustrators' | 'tags'
>) {
  const chips: LibraryFilter[] = filters.selectedStatuses.map(status => ({
    key: status,
    status: true,
    label: COLORING_BOOK_STATUS_LABEL[status],
    remove: () =>
      setFilters({ selectedStatuses: filters.selectedStatuses.filter(value => value !== status) }),
  }));
  if (filters.mysteryOnly)
    chips.push({
      key: 'mystery',
      label: 'Mystery books only',
      remove: () => setFilters({ mysteryOnly: false }),
    });
  if (!filters.selectedStatuses.length && filters.includeArchived)
    chips.push({
      key: 'archived',
      label: 'Include archived',
      remove: () => setFilters({ includeArchived: false }),
    });
  if (!filters.selectedStatuses.length && filters.includeDestashed)
    chips.push({
      key: 'destashed',
      label: 'Include destashed',
      remove: () => setFilters({ includeDestashed: false }),
    });
  return [
    ...chips,
    ...selectedOptions('Publisher', filters.selectedPublishers, publishers, selectedPublishers =>
      setFilters({ selectedPublishers })
    ),
    ...selectedOptions(
      'Illustrator',
      filters.selectedIllustrators,
      illustrators,
      selectedIllustrators => setFilters({ selectedIllustrators })
    ),
    ...selectedOptions('Tag', filters.selectedTags, tags, selectedTags =>
      setFilters({ selectedTags })
    ),
  ];
}
