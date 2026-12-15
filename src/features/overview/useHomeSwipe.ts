import { useRef, type PointerEvent, type MouseEvent } from 'react';
import { feedback } from '@/preview/mobile';
import { settleSwipe } from './homeSwipe';

type Side = 'manage' | 'log';
const slop = 8;

export function useHomeSwipe(
  enabled: boolean,
  side: Side | null,
  anyOpen: boolean,
  reveal: (next: Side | null) => void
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

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    // A scroll may cancel the pointer without a click. Start each press fresh.
    suppressPointerClick.current = false;
    if (!enabled || !track.current || !manage.current || !log.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      sampleX: event.clientX,
      sampleTime: event.timeStamp,
      velocity: 0,
      horizontal: false,
      origin: parseFloat(getComputedStyle(track.current).translate) || 0,
      manageWidth: manage.current.offsetWidth,
      logWidth: log.current.offsetWidth,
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
      // Either drag direction can still produce a click on the project link.
      suppressPointerClick.current = true;
      if (Math.abs(dx) <= Math.abs(dy)) {
        gesture.current = null;
        return;
      }
      drag.horizontal = true;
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
      element.style.setProperty(
        '--handle-opacity',
        String(Math.max(0, 1 - Math.max(0, offset) / 48))
      );
      element.style.setProperty('--shortcuts', String(Math.max(0, 1 + Math.min(0, offset) / 48)));
      element.style.setProperty('--swipe', Math.sign(offset) * distance + 'px');
    }
  }

  function finish(event: PointerEvent) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    gesture.current = null;
    if (track.current) {
      track.current.style.removeProperty('--settle-time');
      track.current.style.removeProperty('--swipe');
      track.current.style.removeProperty('--shortcuts');
      track.current.style.removeProperty('--handle-opacity');
    }
    if (event.type !== 'pointerup') return;
    if (!drag.horizontal) {
      if (anyOpen) {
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
    const next = settleSwipe(
      drag.origin + event.clientX - drag.x,
      velocity,
      drag.manageWidth,
      drag.logWidth
    );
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
      onClick,
    },
  };
}
