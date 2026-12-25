export const isIOS = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const userAgent = navigator.userAgent;
  const platform = navigator.platform;
  const isiOSByUA = /iPad|iPhone|iPod/.test(userAgent);

  // iPadOS 13+ reports as MacIntel and removes "iPad" from UA.
  // Detect by Mac platform combined with touch capability.
  const hasTouchSupport = typeof document !== 'undefined' && 'ontouchend' in document;
  const isModernIPad = platform === 'MacIntel' && hasTouchSupport;

  return isiOSByUA || isModernIPad;
};

export const isSafari = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const userAgent = navigator.userAgent;
  return /Safari/.test(userAgent) && !/Chrome|CriOS|FxiOS|EdgiOS/.test(userAgent);
};

export const isStandalone = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  // Check for iOS standalone mode
  if ('standalone' in window.navigator) {
    return (window.navigator as { standalone?: boolean }).standalone === true;
  }

  // Check for Android/Chrome standalone mode
  if (window.matchMedia) {
    return window.matchMedia('(display-mode: standalone)').matches;
  }

  return false;
};

export const isMacOSSafari = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const userAgent = navigator.userAgent;
  const platform = navigator.platform;

  return (
    /Safari/.test(userAgent) && /Mac/.test(platform) && !/Chrome|CriOS|FxiOS|EdgiOS/.test(userAgent)
  );
};

export const shouldShowIOSInstallPrompt = (): boolean => {
  return isIOS() && isSafari() && !isStandalone();
};

export const shouldShowMacOSInstallPrompt = (): boolean => {
  return isMacOSSafari() && !isStandalone();
};
