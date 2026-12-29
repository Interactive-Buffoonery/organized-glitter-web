export type RandomizerWheelLabelMode = 'name' | 'number';

const DESKTOP_DENSE_THRESHOLD = 8;
const MOBILE_DENSE_THRESHOLD = 6;

export function getRandomizerWheelLabelMode(
  itemCount: number,
  isMobile: boolean
): RandomizerWheelLabelMode {
  const denseThreshold = isMobile ? MOBILE_DENSE_THRESHOLD : DESKTOP_DENSE_THRESHOLD;

  return itemCount > denseThreshold ? 'number' : 'name';
}

export function formatWedgeNumber(index: number): string {
  return String(index + 1);
}
