import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export function useInvalidFieldFocus<T extends HTMLElement>() {
  const fieldsRef = useRef<T>(null);
  const [focusRequest, setFocusRequest] = useState(0);

  useLayoutEffect(() => {
    if (!focusRequest) return;
    const firstInvalid = fieldsRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]:not(:disabled):not([aria-disabled="true"])'
    );
    firstInvalid?.focus({ preventScroll: true });
    firstInvalid?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
  }, [focusRequest]);

  const focusInvalidField = useCallback(() => setFocusRequest(request => request + 1), []);
  return { fieldsRef, focusInvalidField };
}
