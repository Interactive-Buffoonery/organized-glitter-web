export const touchActionClass = 'pointer-coarse:h-11';

export function pluralize(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}
