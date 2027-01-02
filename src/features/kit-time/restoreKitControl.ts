export function restoreKitControl(button: HTMLButtonElement | null, center = false) {
  requestAnimationFrame(() => {
    if (!button?.isConnected || button.disabled) return;
    button.focus({ preventScroll: true });
    const bounds = button.getBoundingClientRect();
    if (center || bounds.top < 0 || bounds.bottom > window.innerHeight) {
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  });
}
