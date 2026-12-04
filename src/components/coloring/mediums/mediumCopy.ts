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
  acrylic_gel_pen: 'Acrylic gel pen',
  other: 'Other',
};

export const mediumCopy = {
  title: 'Coloring mediums',
  done: 'Done',
  close: 'Close',
  loading: 'Loading your coloring mediums…',
  empty: 'No coloring mediums yet. You can add them on this page.',
  newMedium: 'New coloring medium',
  allMediums: (count: number) => `All coloring mediums (${count})`,
  manage: 'Manage coloring mediums',
  onThisPage: 'On this page',
  countOnThisPage: (count: number) => `${count} on this page`,
  searchPlaceholder: (count: number) => `Search ${count} coloring mediums`,
  searchLabel: 'Search coloring mediums',
  noMatch: 'Nothing called that yet. Add it here.',
  addNamed: (name: string) => `Add "${name}"`,
  addFailed: 'Could not add coloring medium',
  form: {
    name: 'Name',
    namePlaceholder: 'Prismacolor Premier 150',
    type: 'Type',
    missingType: "Don't see the coloring medium you need?",
    askForType: 'Ask for it',
    askForTypeTitle: 'Ask for a coloring medium type',
    askForTypeSubtitle: 'Tell me which coloring medium you use and I will add it.',
    brand: 'Brand',
    colorCount: 'Colors',
    notes: 'Notes',
    notesPlaceholder: 'Anything worth remembering',
    addAndUse: 'Add and use',
    cancel: 'Cancel',
  },
};
