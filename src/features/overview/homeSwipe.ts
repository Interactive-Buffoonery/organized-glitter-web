export type SwipeSide = 'manage' | 'log';

export function settleSwipe(
  offset: number,
  velocity: number,
  manageWidth: number,
  logWidth: number,
  openSide: SwipeSide | null = null,
  origin?: number
) {
  const side = offset > 0 ? 'manage' : 'log';
  const width = offset > 0 ? manageWidth : logWidth;
  const distance = Math.abs(offset);
  const projected = Math.sign(offset) * (offset + velocity * 60);

  if (distance < 12) return null;
  if (side === openSide) {
    const start = Math.abs(origin ?? width);
    // A short pull closes either panel, even if the finger slows before release.
    return Math.min(distance, projected) <= start - 16 ? null : side;
  }
  // Momentum alone shouldn't carry a dismissal into the opposite actions.
  if (openSide && distance < width * 0.6) return null;
  return projected < width * 0.42 ? null : side;
}

// Sample the mobile spring for CSS linear(), stopping at the first arrival
// so a closing row never bounces into the opposite actions.
export function swipeSpring(distance: number, velocity: number) {
  const mass = 0.7;
  const damping = 26;
  const stiffness = 330;
  const decay = damping / (2 * mass);
  const frequency = Math.sqrt(stiffness / mass - decay ** 2);
  const speed = distance ? Math.max(-30, Math.min(30, (velocity * 1000) / distance)) : 0;
  const slope = (decay - speed) / frequency;
  const samples = Array.from({ length: 31 }, (_, index) => {
    const t = index / 100;
    const phase = frequency * t;
    const remaining = Math.exp(-decay * t) * (Math.cos(phase) + slope * Math.sin(phase));
    return Math.min(1, 1 - remaining).toFixed(4);
  });
  return `linear(${samples.join(',')})`;
}
