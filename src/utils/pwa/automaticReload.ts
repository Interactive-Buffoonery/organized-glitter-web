import { useLayoutEffect } from 'react';

let blockers = 0;
let pending: (() => void) | undefined;

function reloadIfReady() {
  if (blockers || !pending) return;
  const reload = pending;
  pending = undefined;
  reload();
}

export function requestAutomaticReload(reload = () => window.location.reload()) {
  pending ??= reload;
  reloadIfReady();
}

export function useAutomaticReloadBlocker(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    blockers++;
    return () => {
      blockers--;
      // Let replacement editors mount and draft cleanup finish before leaving.
      if (!blockers && pending) window.setTimeout(reloadIfReady, 0);
    };
  }, [active]);
}
