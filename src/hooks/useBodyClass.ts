import { useLayoutEffect } from 'react';

/** Marks the page for CSS that reaches outside a component, without a costly `:has()` rule. */
export function useBodyClass(name: string, active = true) {
  useLayoutEffect(() => {
    if (!active) return;
    document.body.classList.add(name);
    return () => document.body.classList.remove(name);
  }, [name, active]);
}
