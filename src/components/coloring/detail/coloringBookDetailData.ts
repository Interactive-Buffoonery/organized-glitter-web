import type { DetailFieldItem } from '@/components/shared/DetailFields';

export function visibleItems(items: DetailFieldItem[]) {
  return items.filter(item => item.value !== undefined && item.value !== null && item.value !== '');
}

export function summarizeColoringBookDetails(items: DetailFieldItem[]) {
  return visibleItems(items)
    .map(({ value, href }) => {
      const label = value ? String(value).trim() : '';
      if (!href) return label;
      try {
        return new URL(href).hostname || label;
      } catch {
        return label;
      }
    })
    .filter(Boolean)
    .join(' · ');
}
