import type { SyntheticEvent } from 'react';

/** The row clips its link's own ring, so the wrapper shows it instead. */
function syncFocusRing({ currentTarget }: SyntheticEvent<HTMLElement>) {
  currentTarget
    .closest('.library-hold')
    ?.toggleAttribute('data-focus-ring', currentTarget.matches(':focus-visible'));
}

export const libraryRowFocus = {
  onFocus: syncFocusRing,
  onBlur: syncFocusRing,
  onKeyDown: syncFocusRing,
  onKeyUp: syncFocusRing,
};
