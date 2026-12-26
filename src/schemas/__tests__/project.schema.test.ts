import { describe, it, expect } from 'vitest';
import {
  BaseProjectFormObjectSchema,
  ProjectFormSchema,
  validateProjectFormValues,
} from '../project.schema';

const validBase = {
  userId: 'abc123def456ghi',
  title: 'Test Project',
  status: 'wishlist' as const,
};

describe('BaseProjectFormObjectSchema', () => {
  describe('optional numeric fields', () => {
    it('should accept valid color counts', () => {
      const result = BaseProjectFormObjectSchema.safeParse({
        ...validBase,
        colorCount: '48',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.colorCount).toBe(48);
      }
    });
  });
});

describe('ProjectFormSchema cross-field validation', () => {
  it.each([
    ['datePurchased', 'dateStarted'],
    ['dateStarted', 'dateCompleted'],
  ])('rejects %s after %s', (earlier, later) => {
    const result = ProjectFormSchema.safeParse({
      ...validBase,
      [earlier]: '2025-06-01',
      [later]: '2025-01-01',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map(issue => issue.path.join('.'))).toContain(later);
  });

  it('should accept same day for start and completion', () => {
    const result = ProjectFormSchema.safeParse({
      ...validBase,
      dateStarted: '2025-03-15',
      dateCompleted: '2025-03-15',
    });
    expect(result.success).toBe(true);
  });
});

describe('validateProjectFormValues', () => {
  it('reports whitespace-only titles as required', () => {
    const result = validateProjectFormValues({ ...validBase, title: '   ' }, '2026-10-04');
    expect(result.isValid).toBe(false);
    expect(result.fieldErrors.title).toBe('Title is required');
  });

  it('maps non-number color count validation errors to the colorCount field', () => {
    const result = validateProjectFormValues(
      {
        ...validBase,
        colorCount: 'many',
      },
      '2026-10-04'
    );

    expect(result.isValid).toBe(false);
    expect(result.fieldErrors.colorCount).toBe('# of colors must be a number');
  });
});
