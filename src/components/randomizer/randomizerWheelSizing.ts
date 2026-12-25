export type WheelTextProps = {
  fontSize: number;
  strokeWidth: number;
};

export type WheelState = {
  isMobile: boolean;
  isTouchDevice: boolean;
  isSpinning: boolean;
  isDisabled: boolean;
};

export function getResponsiveWheelSize(width: number, height: number) {
  const isLandscape = width > height;
  if (width >= 1024) return 560;
  if (width >= 920 && isLandscape) return 480;
  if (width >= 768 && isLandscape) return 420;
  if (width >= 640) return 384;
  if (width >= 480) return 320;
  if (width >= 360) return 288;
  return 240;
}
