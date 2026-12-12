export type CountUnit = 'page' | 'painting';

export const countUnit = (count: number | undefined, unit: string): string =>
  count === 1 ? unit : `${unit}s`;
