import { useCallback, useLayoutEffect, useRef, type Ref } from 'react';

/**
 * Sets `data-has-icon` when a direct child is an svg, for the tighter padding in
 * `buttonVariants`. A `:has(> svg)` rule slows every style update on large screens.
 */
export function useIconPadding<T extends Element>(ref?: Ref<T>) {
  const node = useRef<T | null>(null);
  // Runs after every render so conditional icons and spinners are tracked.
  useLayoutEffect(() => {
    const element = node.current;
    element?.toggleAttribute(
      'data-has-icon',
      Array.from(element.children).some(child => child.localName === 'svg')
    );
  });
  return useCallback(
    (element: T | null) => {
      node.current = element;
      if (typeof ref === 'function') return ref(element);
      if (ref) ref.current = element;
    },
    [ref]
  );
}
