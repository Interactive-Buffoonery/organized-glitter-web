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
      const host = href && URL.canParse(href) ? new URL(href).hostname : '';
      return host || (value ? String(value).trim() : '');
    })
    .filter(Boolean)
    .join(' · ');
}
