export function settleSwipe(
  offset: number,
  velocity: number,
  manageWidth: number,
  logWidth: number
) {
  const width = offset > 0 ? manageWidth : logWidth;
  // Project 100 ms along the current side. Reversing past zero closes the row.
  const projected = Math.sign(offset) * (offset + velocity * 100);
  if (Math.abs(offset) < 12 || projected < width / 2) return null;
  return offset > 0 ? 'manage' : 'log';
}
