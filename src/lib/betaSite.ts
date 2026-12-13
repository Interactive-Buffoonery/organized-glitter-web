export function isBetaSite(environment: string | undefined, url: string | undefined) {
  return (
    environment === 'preview' &&
    (url === 'https://organized-glitter-dev.view.fast' ||
      url === 'https://beta.organizedglitter.app')
  );
}
