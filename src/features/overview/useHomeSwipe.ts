import { useEffect, useRef, type PointerEvent, type MouseEvent } from 'react';
import { feedback } from '@/preview/mobile';
import { settleSwipe, swipeSpring, type SwipeSide as Side } from './homeSwipe';

const restingSpring = swipeSpring(0, 0);
const slop = 8;

export function useHomeSwipe(
  enabled: boolean,
  side: Side | null,
  anyOpen: boolean,
  reveal: (next: Side | null) => void,
  openMenu: () => void,
  mode: 'home' | 'row' | 'grid' = 'home'
) {
  const track = useRef<HTMLDivElement>(null);
  const manage = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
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
    manageWidth: number;
    logWidth: number;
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
      manageWidth: manage.current?.offsetWidth ?? 0,
      logWidth: log.current?.offsetWidth ?? 0,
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
      if (mode === 'grid' || Math.abs(dx) <= Math.abs(dy)) {
        gesture.current = null;
        return;
      }
      drag.horizontal = true;
      // Grab a settling row where it is when horizontal movement wins.
      drag.origin = parseFloat(getComputedStyle(element).translate) || 0;
      if (anyOpen && !side) reveal(null);
      drag.x += Math.sign(dx) * slop;
    }
    const elapsed = event.timeStamp - drag.sampleTime;
    if (elapsed >= 16) {
      drag.velocity = (event.clientX - drag.sampleX) / elapsed;
      drag.sampleX = event.clientX;
      drag.sampleTime = event.timeStamp;
    }
    const offset = drag.origin + event.clientX - drag.x;
    const limit = offset > 0 ? drag.manageWidth : drag.logWidth;
    const excess = Math.max(0, Math.abs(offset) - limit);
    const distance = Math.min(Math.abs(offset), limit) + (24 * excess) / (80 + excess);
    if (!drag.reduced) {
      element.style.setProperty('--settle-time', '0ms');
      const position = Math.sign(offset) * distance;
      element.style.setProperty('--home-swipe', position + 'px');
      const count = (offset > 0 ? manage : log).current?.childElementCount;
      const slots = mode === 'home' ? (offset > 0 ? 3 : 2) : (count ?? 0);
      element.style.setProperty('--home-slots', String((position / limit) * slots));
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
        reveal(null);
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
      ? settleSwipe(
          drag.origin + event.clientX - drag.x,
          velocity,
          drag.manageWidth,
          drag.logWidth,
          side,
          drag.origin
        )
      : side;
    const element = track.current;
    if (element && !drag.reduced) {
      const target = next === 'manage' ? drag.manageWidth : next === 'log' ? -drag.logWidth : 0;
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
    if (next !== side) feedback('selection');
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
    manage,
    log,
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
