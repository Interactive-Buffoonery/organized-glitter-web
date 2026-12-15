export function settleSwipe(
  offset: number,
  velocity: number,
  width: number,
  open = false,
  origin = -width
) {
  if (offset > -12 || width <= 0) return false;
  const projected = offset + velocity * 60;
  // A short pull back closes the panel, even on a slow release.
  return open ? projected < origin + 16 : projected <= -width * 0.42;
}

// Sample the mobile spring for CSS linear(), stopping at the first arrival
// so a closing row never bounces past the closed position.
export function swipeSpring(distance: number, velocity: number) {
  const mass = 0.7;
  const damping = 26;
  const stiffness = 330;
  const decay = damping / (2 * mass);
  const frequency = Math.sqrt(stiffness / mass - decay ** 2);
  const speed = distance ? Math.max(0, Math.min(30, (velocity * 1000) / distance)) : 0;
  const slope = (decay - speed) / frequency;
  const samples = Array.from({ length: 31 }, (_, index) => {
    const t = index / 100;
    const phase = frequency * t;
    const remaining = Math.exp(-decay * t) * (Math.cos(phase) + slope * Math.sin(phase));
    return Math.min(1, 1 - remaining).toFixed(4);
  });
  return `linear(${samples.join(',')})`;
}
