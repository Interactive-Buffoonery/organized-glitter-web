import type { ColoringMediumType } from '@/types/coloringMedium';

// Every user-facing string for picking and adding coloring mediums.
export const MEDIUM_TYPE_LABELS: Record<ColoringMediumType, string> = {
  colored_pencil: 'Colored pencil',
  alcohol_marker: 'Alcohol marker',
  water_based_marker: 'Water based marker',
  gel_pen: 'Gel pen',
  watercolor: 'Watercolor',
  pastel: 'Pastel',
  acrylic_paint_pen: 'Acrylic paint pen',
  other: 'Other',
};

export const mediumCopy = {
  title: 'Mediums',
  done: 'Done',
  loading: 'Loading mediums…',
  empty: 'No mediums yet. Add what you are using on this page.',
  newMedium: 'New medium',
  allMediums: (count: number) => `All mediums (${count})`,
  manage: 'Manage mediums',
  onThisPage: 'On this page',
  countOnThisPage: (count: number) => `${count} on this page`,
  searchPlaceholder: (count: number) => `Search ${count} mediums`,
  searchLabel: 'Search mediums',
  noMatch: 'Nothing called that yet. Add it here.',
  addNamed: (name: string) => `Add "${name}"`,
  addFailed: 'Could not add medium',
  form: {
    name: 'Name',
    namePlaceholder: 'Prismacolor Premier 150',
    type: 'Type',
    brand: 'Brand (optional)',
    colorCount: 'Colors (optional)',
    notes: 'Notes (optional)',
    notesPlaceholder: 'Anything worth remembering',
    addAndUse: 'Add and use',
    cancel: 'Cancel',
  },
};
