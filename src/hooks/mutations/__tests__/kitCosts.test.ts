import { expect, it, vi, beforeEach, afterEach } from 'vitest';
import { validateProjectFormValues } from '@/schemas/project.schema';
import { toExpandedProject } from '@/services/pocketbase/projectMappers';
import type { ProjectsResponse } from '@/types/pocketbase.types';
import { toCreateProjectInput, toUpdateProjectInput } from '../projectCommands';
import { buildCreateProjectFormData, buildUpdateProjectFormData } from '../projectMutationAdapters';

beforeEach(() => {
  vi.stubEnv('OG_BETA_FEATURES', 'og-kit-details');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

it('keeps free, cleared and unedited kit amounts distinct', async () => {
  const form = {
    title: 'Aurora',
    userId: 'owner',
    status: 'wishlist' as const,
    price: '0',
    shippingCost: '4.5',
    tax: '',
    totalPaid: '3.25',
    currency: 'EUR',
  };
  const created = await buildCreateProjectFormData(toCreateProjectInput(form, form.userId));
  expect(Object.fromEntries(created)).toMatchObject({
    price: '0',
    price_has_value: 'true',
    shipping_cost: '4.5',
    shipping_cost_has_value: 'true',
    total_paid: '3.25',
    total_paid_has_value: 'true',
    currency: 'EUR',
  });
  expect(created.has('tax')).toBe(false);
  const edited = await buildUpdateProjectFormData(
    toUpdateProjectInput('kit', { ...form, shippingCost: '', tax: '0', totalPaid: undefined }),
    form.userId
  );
  expect(Object.fromEntries(edited)).toMatchObject({
    shipping_cost: '',
    shipping_cost_has_value: 'false',
    tax: '0',
    tax_has_value: 'true',
  });
  expect(edited.has('total_paid')).toBe(false);
  expect(edited.has('total_paid_has_value')).toBe(false);
  const kit = toExpandedProject({
    price: 0,
    price_has_value: true,
    shipping_cost: 0,
    shipping_cost_has_value: false,
    tax: 0,
    tax_has_value: true,
    total_paid: 3.25,
    total_paid_has_value: true,
    currency: 'EUR',
  } as ProjectsResponse);
  expect(kit).toMatchObject({ price: 0, tax: 0, totalPaid: 3.25, currency: 'EUR' });
  expect(kit.shippingCost).toBeUndefined();
});

it('rejects non-decimal amounts instead of silently changing the cost', () => {
  const { fieldErrors } = validateProjectFormValues(
    {
      title: 'Aurora',
      userId: 'abcdefghijklmno',
      status: 'wishlist',
      price: '1e3',
      shippingCost: '0x10',
      tax: '-2',
      totalPaid: '3.25',
    },
    '2026-12-13'
  );
  expect(Object.keys(fieldErrors).sort()).toEqual(['price', 'shippingCost', 'tax']);
});

it('saves kit details and clears them without erasing omitted fields', async () => {
  const form = {
    title: 'Aurora',
    userId: 'owner',
    status: 'wishlist' as const,
    rating: 4,
    drillCoverage: 'partial' as const,
    outcome: 'gifted' as const,
  };
  const created = await buildCreateProjectFormData(toCreateProjectInput(form, form.userId));
  expect(Object.fromEntries(created)).toMatchObject({
    rating: '4',
    drill_coverage: 'partial',
    outcome: 'gifted',
  });
  const edited = await buildUpdateProjectFormData(
    toUpdateProjectInput('kit', { ...form, rating: null, drillCoverage: undefined, outcome: null }),
    form.userId
  );
  expect(Object.fromEntries(edited)).toMatchObject({ rating: '', outcome: '' });
  expect(edited.has('drill_coverage')).toBe(false);
  const kit = toExpandedProject({
    rating: 0,
    drill_coverage: 'partial',
  } as ProjectsResponse);
  expect(kit.drillCoverage).toBe('partial');
  expect(kit.rating).toBeUndefined();
  expect(kit.outcome).toBeUndefined();
});

it('leaves hidden beta values untouched when editing an ordinary kit', async () => {
  vi.stubEnv('OG_BETA_FEATURES', '');
  const form = {
    title: 'New title',
    userId: 'owner',
    status: 'wishlist' as const,
    price: '',
    rating: null,
    currency: '',
    outcome: null,
    drillCoverage: null,
  };
  const edited = await buildUpdateProjectFormData(toUpdateProjectInput('kit', form), form.userId);
  expect(edited.get('title')).toBe('New title');
  expect(
    [...edited.keys()].filter(key =>
      ['price', 'price_has_value', 'currency', 'rating', 'outcome', 'drill_coverage'].includes(key)
    )
  ).toEqual([]);
});
