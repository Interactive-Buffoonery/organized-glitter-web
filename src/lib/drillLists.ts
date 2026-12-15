import { betaFeature } from './releaseFeatures';

export const drillLists = [
  ...(import.meta.env.OG_BETA_FEATURES && betaFeature('og-spare-drills')
    ? [
        {
          label: 'Spare drills',
          href: '/options/spare-drills',
          collection: 'spare_drills',
        } as const,
      ]
    : []),
  ...(import.meta.env.OG_BETA_FEATURES && betaFeature('og-custom-colors')
    ? [
        {
          label: 'Custom colors',
          href: '/options/custom-colors',
          collection: 'custom_colors',
        } as const,
      ]
    : []),
];
export type DrillCollection = (typeof drillLists)[number]['collection'];
