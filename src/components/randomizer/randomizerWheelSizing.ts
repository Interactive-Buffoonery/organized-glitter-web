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

export function getResponsiveWheelSize(width: number) {
  if (width >= 480) return 320;
  if (width >= 360) return 288;
  return 240;
}
