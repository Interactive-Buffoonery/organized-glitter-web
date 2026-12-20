export function isBetaSite(environment: string | undefined, url: string | undefined) {
  return environment === 'preview' && isBetaOrigin(url);
}

export function isBetaOrigin(url: string | undefined) {
  return (
    url === 'https://organized-glitter-dev.view.fast' || url === 'https://beta.organizedglitter.app'
  );
}

export const collectionKeys = ['og-collections', 'og-collection-randomizer'] as const;

export const betaKeys = [
  ...collectionKeys,
  'og-kit-details',
  'og-kit-time',
  'og-gemsflow-import',
  'og-spare-drills',
  'og-custom-colors',
  'og-kit-colors',
] as const;

export function betaFeatureKeys(result: unknown) {
  if (
    !result ||
    typeof result !== 'object' ||
    !('errorsWhileComputingFlags' in result) ||
    result.errorsWhileComputingFlags !== false ||
    !('flags' in result)
  )
    return [];
  const flags = result.flags;
  if (!flags || typeof flags !== 'object') return [];
  return betaKeys.filter(key => {
    if (!Object.hasOwn(flags, key)) return false;
    const flag: unknown = Reflect.get(flags, key);
    return (
      !!flag &&
      typeof flag === 'object' &&
      'enabled' in flag &&
      flag.enabled === true &&
      !('failed' in flag && flag.failed)
    );
  });
}

export function googlePhotosClientId(env: Record<string, string | undefined>) {
  if (
    env.VITE_GOOGLE_PHOTOS_ENABLED !== 'true' ||
    !isBetaSite(env.VITE_DEPLOYMENT_ENVIRONMENT, env.VITE_APP_URL)
  ) {
    return '';
  }
  return env.VITE_GOOGLE_PHOTOS_CLIENT_ID?.trim() ?? '';
}
