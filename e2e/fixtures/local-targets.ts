// Keep this file free of Playwright imports. Loading Playwright in a Vitest worker stalls for minutes.

// Node and browsers disagree on IPv6 hostname brackets; accept both.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export const isLocalUrl = (value: string | undefined) => {
  if (!value) return false;

  try {
    const url = new URL(value);
    return LOCAL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
};

export const getLocalE2ESkipReason = ({
  appUrl,
  pocketBaseUrl,
  specName,
}: {
  appUrl: string | undefined;
  pocketBaseUrl: string | undefined;
  specName: string;
}): string | null => {
  if (isLocalUrl(appUrl) && isLocalUrl(pocketBaseUrl)) {
    return null;
  }

  return [
    `${specName} mutates data and only runs against localhost targets.`,
    `APP URL: ${appUrl || '(missing)'}`,
    `PocketBase URL: ${pocketBaseUrl || '(missing)'}`,
  ].join('\n');
};
