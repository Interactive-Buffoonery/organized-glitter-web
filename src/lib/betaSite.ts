export function isBetaSite(environment: string | undefined, url: string | undefined) {
  return (
    environment === 'preview' &&
    (url === 'https://organized-glitter-dev.view.fast' ||
      url === 'https://beta.organizedglitter.app')
  );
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
