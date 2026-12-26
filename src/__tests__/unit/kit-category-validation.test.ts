import { describe, it, expect } from 'vitest';
import { validateKitCategoryValue } from '@/utils/csv/csvValidation';

describe('validateKitCategoryValue', () => {
  it('maps full-kit aliases to "full"', () => {
    const fullAliases = [
      'full drill',
      'full-drill',
      'full sized',
      'full sized kit',
      'full_sized_kit',
      'full coverage',
      'full size',
      'large',
      'big',
    ];

    for (const alias of fullAliases) {
      expect(validateKitCategoryValue(alias)).toBe('full');
    }
  });

  it('returns undefined for unrecognized values', () => {
    expect(validateKitCategoryValue('gobbledygook')).toBeUndefined();
    expect(validateKitCategoryValue('extra large')).toBeUndefined();
    expect(validateKitCategoryValue('medium')).toBeUndefined();
  });
});
