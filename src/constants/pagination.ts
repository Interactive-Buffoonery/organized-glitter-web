export const LIBRARY_PAGE_SIZES = Object.freeze([25, 50, 100] as const);

export const parsePositiveSafeInteger = (value: string | null): number | undefined => {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
};
