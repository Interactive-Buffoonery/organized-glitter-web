export function restoreRowActionFocus(event: Event, trigger: HTMLButtonElement | null) {
  if (!trigger?.isConnected || trigger.getClientRects().length === 0) return;
  event.preventDefault();
  trigger.focus({ preventScroll: true });
}
