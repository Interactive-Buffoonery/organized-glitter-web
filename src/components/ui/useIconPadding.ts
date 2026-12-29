import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';

type Props = { children?: ReactNode };

/** An svg, or a component with no children or image source, which is how icons are written. */
function looksLikeIcon(child: ReactNode): boolean {
  if (!isValidElement<Props>(child)) return false;
  if (child.type === Fragment) return hasIcon(child.props.children);
  if (typeof child.type === 'string') return child.type === 'svg';
  return !child.props.children && !('src' in child.props);
}

const hasIcon = (children: ReactNode) => Children.toArray(children).some(looksLikeIcon);

/**
 * Sets `data-has-icon` when a direct child is an svg, for the tighter padding in
 * `buttonVariants`. A `:has(> svg)` rule slows every style update on large screens.
 *
 * Rendering sets it from the children so the padding never animates in. The effect
 * then checks the real element, which also covers components that only look like icons.
 */
export function useIconPadding<T extends Element>(
  ref: Ref<T> | undefined,
  children: ReactNode,
  asChild = false
) {
  const node = useRef<T | null>(null);
  useLayoutEffect(() => {
    const element = node.current;
    element?.toggleAttribute(
      'data-has-icon',
      Array.from(element.children).some(child => child.localName === 'svg')
    );
  });
  const setNode = useCallback(
    (element: T | null) => {
      node.current = element;
      if (typeof ref === 'function') return ref(element);
      if (ref) ref.current = element;
    },
    [ref]
  );
  const content = asChild && isValidElement<Props>(children) ? children.props.children : children;
  return { ref: setNode, 'data-has-icon': hasIcon(content) ? '' : undefined };
}
