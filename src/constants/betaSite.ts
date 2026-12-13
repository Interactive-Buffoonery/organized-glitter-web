import { isBetaSite } from '@/lib/betaSite';

export const betaSite = isBetaSite(
  import.meta.env.VITE_DEPLOYMENT_ENVIRONMENT,
  import.meta.env.VITE_APP_URL
);
export const mainSiteUrl = 'https://organizedglitter.app/';
