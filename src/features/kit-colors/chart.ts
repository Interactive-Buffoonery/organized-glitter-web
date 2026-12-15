import type { SpareDrillsRecord } from '@/types/pocketbase.types';
import palette from './palette.json';

export const shapes = [
  'Round',
  'Square',
  'Special',
  'Crystal round',
  'Crystal square',
  'Crystal special',
] as const;
export const normalize = (value: string) => value.trim().toLowerCase();
export const shapeName = (value: string) =>
  shapes.find(shape => normalize(shape) === normalize(value).replace(/[_ -]+/g, ' ')) ?? value;
type Color = { catalog: string; code: string; drill_type: string };
type Stock = Omit<SpareDrillsRecord, 'id' | 'created' | 'updated' | 'user'>;
export function spareBags(color: Color, stock: Stock[]) {
  const row = stock.find(
    item =>
      normalize(item.catalog) === normalize(color.catalog) &&
      normalize(item.code) === normalize(color.code)
  );
  const key = shapeName(color.drill_type);
  switch (key) {
    case 'Round':
      return row?.round;
    case 'Square':
      return row?.square;
    case 'Special':
      return row?.special;
    case 'Crystal round':
      return row?.crystal_round;
    case 'Crystal square':
      return row?.crystal_square;
    case 'Crystal special':
      return row?.crystal_special;
  }
}
export const dmc = Object.entries(palette).map(([code, [name, hex]]) => ({
  catalog: 'DMC',
  code,
  name,
  hex,
}));
export const colorKey = (row: Pick<Color, 'catalog' | 'code'>) =>
  JSON.stringify([normalize(row.catalog), normalize(row.code)]);
export function bags(n: number) {
  return n === 0.5 ? '½ bag' : n + ' bag' + (n === 1 ? '' : 's');
}
