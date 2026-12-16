import { useEffect, useRef, type PointerEvent, type MouseEvent } from 'react';
import { feedback } from '@/preview/mobile';
import { settleSwipe, swipeSpring } from './homeSwipe';

const restingSpring = swipeSpring(0, 0);
const slop = 8;

export function useHomeSwipe(
  enabled: boolean,
  open: boolean,
  anyOpen: boolean,
  reveal: (next: boolean) => void,
  openMenu: () => void,
  mode: 'home' | 'row' | 'grid' = 'home'
) {
  const track = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const suppressPointerClick = useRef(false);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    sampleX: number;
    sampleTime: number;
    velocity: number;
    horizontal: boolean;
    origin: number;
    width: number;
    reduced: boolean;
  } | null>(null);

  const cancelHold = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelHold.current?.(), [enabled, anyOpen]);

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    // A scroll may cancel the pointer without a click. Start each press fresh.
    suppressPointerClick.current = false;
    if (!enabled || !track.current) return;
    if (
      mode !== 'home' &&
      event.pointerType === 'touch' &&
      (event.clientX < 20 || event.clientX > window.innerWidth - 20)
    )
      return;
    const target = mode === 'home' ? event.currentTarget : event.target;
    if (target instanceof Element) target.setPointerCapture(event.pointerId);
    if (event.pointerType === 'touch' && !anyOpen) {
      const cancel = () => {
        window.clearTimeout(timer);
        window.removeEventListener('pointerdown', cancel, true);
        window.removeEventListener('scroll', cancel);
        cancelHold.current = null;
      };
      const timer = window.setTimeout(() => {
        cancel();
        gesture.current = null;
        suppressPointerClick.current = true;
        // A drawer can open under the finger. Cancel the browser's synthetic
        // tap on release so it cannot activate an action in the new menu.
        const release = new AbortController();
        const options = { capture: true, signal: release.signal };
        window.addEventListener(
          'touchend',
          event => {
            event.preventDefault();
            release.abort();
          },
          { ...options, passive: false }
        );
        window.addEventListener('touchcancel', () => release.abort(), options);
        window.addEventListener('pointerdown', () => release.abort(), options);
        feedback('selection');
        openMenu();
      }, 500);
      cancelHold.current = cancel;
      // A second finger can land outside this row when starting a pinch.
      window.addEventListener('pointerdown', cancel, true);
      window.addEventListener('scroll', cancel, { passive: true });
    }
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      sampleX: event.clientX,
      sampleTime: event.timeStamp,
      velocity: 0,
      horizontal: false,
      origin: 0,
      width: panel.current?.offsetWidth ?? 0,
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  }

  function onPointerMove(event: PointerEvent) {
    const drag = gesture.current;
    const element = track.current;
    if (!drag || drag.id !== event.pointerId || !element) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) <= slop) return;
      cancelHold.current?.();
      // Either drag direction can still produce a click on the project link.
      suppressPointerClick.current = true;
      if (mode === 'grid' || !drag.width || Math.abs(dx) <= Math.abs(dy)) {
        gesture.current = null;
        return;
      }
      drag.horizontal = true;
      // Grab a settling row where it is when horizontal movement wins.
      drag.origin = parseFloat(getComputedStyle(element).translate) || 0;
      if (mode === 'home' && !open && drag.origin === 0) {
        // Preserve each label's resting line count while the shortcuts narrow the row.
        const labels = element.querySelectorAll<HTMLElement>('.home-swipe-label');
        const single = Array.from(
          labels,
          label => label.offsetHeight < parseFloat(getComputedStyle(label).lineHeight) * 1.5
        );
        labels.forEach((label, index) => label.toggleAttribute('data-single-line', single[index]));
      }
      if (anyOpen && !open) reveal(false);
      drag.x += Math.sign(dx) * slop;
    }
    const elapsed = event.timeStamp - drag.sampleTime;
    if (elapsed >= 16) {
      drag.velocity = (event.clientX - drag.sampleX) / elapsed;
      drag.sampleX = event.clientX;
      drag.sampleTime = event.timeStamp;
    }
    const distance = Math.max(0, drag.x - event.clientX - drag.origin);
    const excess = Math.max(0, distance - drag.width);
    if (!drag.reduced) {
      element.style.setProperty('--settle-time', '0ms');
      const position = -Math.min(distance, drag.width) - (24 * excess) / (80 + excess);
      element.style.setProperty('--home-swipe', position + 'px');
      const count = mode === 'home' ? 3 : (panel.current?.childElementCount ?? 0);
      element.style.setProperty('--home-slots', String((position / drag.width) * count));
    }
  }

  function finish(event: PointerEvent) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    cancelHold.current?.();
    gesture.current = null;
    if (!drag.horizontal) {
      if (event.type === 'pointerup' && anyOpen) {
        suppressPointerClick.current = true;
        reveal(false);
      }
      return;
    }
    const elapsed = event.timeStamp - drag.sampleTime;
    const velocity =
      elapsed > 70
        ? 0
        : elapsed >= 16 && event.clientX !== drag.sampleX
          ? (event.clientX - drag.sampleX) / elapsed
          : drag.velocity;
    const released = event.type === 'pointerup';
    const next = released
      ? settleSwipe(drag.origin + event.clientX - drag.x, velocity, drag.width, open, drag.origin)
      : open;
    const element = track.current;
    if (element && !drag.reduced) {
      const target = next ? -drag.width : 0;
      const position = parseFloat(element.style.getPropertyValue('--home-swipe'));
      element.style.setProperty(
        '--settle-curve',
        released && velocity ? swipeSpring(target - position, velocity) : restingSpring
      );
      element.style.removeProperty('--settle-time');
      element.style.removeProperty('--home-swipe');
      element.style.removeProperty('--home-slots');
    }
    if (!released) return;
    if (next !== open) feedback('selection');
    reveal(next);
  }

  function onClick(event: MouseEvent) {
    if (suppressPointerClick.current && event.detail !== 0) {
      event.preventDefault();
      suppressPointerClick.current = false;
    }
  }

  return {
    track,
    panel,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
      onLostPointerCapture: finish,
      onContextMenu(event: MouseEvent) {
        if (
          enabled &&
          (cancelHold.current ||
            ('pointerType' in event.nativeEvent && event.nativeEvent.pointerType === 'touch'))
        )
          event.preventDefault();
      },
      onClick,
    },
  };
}
