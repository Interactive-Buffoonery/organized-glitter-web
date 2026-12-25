export interface TagColor {
  name: string;
  hex: string;
}

/**
 * 12 distinct, accessible colors for automatic assignment
 */
export const TAG_COLOR_PALETTE: TagColor[] = [
  {
    name: 'Blue',
    hex: '#3B82F6',
  },
  {
    name: 'Red',
    hex: '#EF4444',
  },
  {
    name: 'Green',
    hex: '#10B981',
  },
  {
    name: 'Amber',
    hex: '#F59E0B',
  },
  {
    name: 'Purple',
    hex: '#8B5CF6',
  },
  {
    name: 'Pink',
    hex: '#EC4899',
  },
  {
    name: 'Gray',
    hex: '#6B7280',
  },
  {
    name: 'Teal',
    hex: '#14B8A6',
  },
  {
    name: 'Orange',
    hex: '#F97316',
  },
  {
    name: 'Lime',
    hex: '#84CC16',
  },
  {
    name: 'Indigo',
    hex: '#6366F1',
  },
  {
    name: 'Rose',
    hex: '#F43F5E',
  },
];
