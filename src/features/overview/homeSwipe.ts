export type SwipeSide = 'manage' | 'log';

export function settleSwipe(
  offset: number,
  velocity: number,
  manageWidth: number,
  logWidth: number,
  openSide: SwipeSide | null = null
) {
  const side = offset > 0 ? 'manage' : 'log';
  const width = offset > 0 ? manageWidth : logWidth;
  // Moving 42% of the way from either resting position is enough to switch.
  const threshold = side === openSide ? 0.58 : 0.42;
  const projected = Math.sign(offset) * (offset + velocity * 60);
  if (Math.abs(offset) < 12 || projected < width * threshold) return null;
  return side;
}

// Sample a critically damped spring over 300 ms. Limit the initial slope so
// even a fast flick with only a few pixels left cannot overshoot the target.
export function swipeSpring(distance: number, velocity: number) {
  const rate = 26;
  const speed = distance ? Math.max(0, Math.min(rate, (velocity * 1000) / distance)) : 0;
  const samples = Array.from({ length: 31 }, (_, index) => {
    const t = index / 100;
    return index === 30 ? 1 : (1 - (1 + (rate - speed) * t) * Math.exp(-rate * t)).toFixed(4);
  });
  return `linear(${samples.join(',')})`;
}
