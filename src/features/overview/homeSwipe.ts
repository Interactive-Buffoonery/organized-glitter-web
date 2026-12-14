export function settleSwipe(
  offset: number,
  velocity: number,
  manageWidth: number,
  logWidth: number
) {
  const width = offset > 0 ? manageWidth : logWidth;
  const projected = Math.abs(offset) + Math.sign(offset) * velocity * 100;
  if (Math.abs(offset) < 12 || projected < width / 2) return null;
  return offset > 0 ? 'manage' : 'log';
}
