export type ColoringBookMetadataItem = {
  label: string;
  value?: string | number | false | null;
  href?: string;
};

export function visibleItems(items: ColoringBookMetadataItem[]) {
  return items.filter(item => item.value !== undefined && item.value !== null && item.value !== '');
}

export function summarizeColoringBookDetails(items: ColoringBookMetadataItem[]) {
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
