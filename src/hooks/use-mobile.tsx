import * as React from 'react';

// Enhanced breakpoint definitions to match our Tailwind config
const BREAKPOINTS = {
  sm: 640,
  lg: 1024,
  xl: 1280,
} as const;

const MOBILE_BREAKPOINT = BREAKPOINTS.lg;
const checkTouchDevice = (): boolean => {
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
};

interface DeviceInfo {
  isMobile: boolean;
  isPhone: boolean;
  isTouchDevice: boolean;
  isTablet: boolean;
  width: number;
  height: number;
}

export function useMobileDevice() {
  const [deviceInfo, setDeviceInfo] = React.useState<DeviceInfo>({
    isMobile: false,
    isPhone: false,
    isTouchDevice: false,
    isTablet: false,
    width: 1024,
    height: 768,
  });

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const mqlTouch = window.matchMedia('(hover: none) and (pointer: coarse)');

    const updateDeviceInfo = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const touchDevice = checkTouchDevice();
      const screenSizeMobile = width < MOBILE_BREAKPOINT;
      const isTablet = touchDevice && width >= BREAKPOINTS.sm && width < BREAKPOINTS.xl;

      setDeviceInfo({
        isMobile: screenSizeMobile,
        isPhone: width < BREAKPOINTS.sm,
        isTouchDevice: touchDevice,
        isTablet,
        width,
        height,
      });
    };

    mql.addEventListener('change', updateDeviceInfo);
    mqlTouch.addEventListener('change', updateDeviceInfo);
    window.addEventListener('resize', updateDeviceInfo);
    updateDeviceInfo(); // Initial check

    return () => {
      mql.removeEventListener('change', updateDeviceInfo);
      mqlTouch.removeEventListener('change', updateDeviceInfo);
      window.removeEventListener('resize', updateDeviceInfo);
    };
  }, []);

  return deviceInfo;
}

export function useIsMobile() {
  const { isMobile } = useMobileDevice();
  return isMobile;
}
