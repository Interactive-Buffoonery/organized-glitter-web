import { betaFeature } from '@/lib/releaseFeatures';

export const collectionsEnabled = () => betaFeature('og-collections');
export const collectionSpinsEnabled = () =>
  collectionsEnabled() && betaFeature('og-collection-randomizer');
