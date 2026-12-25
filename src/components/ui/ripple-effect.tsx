import React, { useState, useCallback, useRef } from 'react';
import { createLogger } from '@/utils/logger';

const rippleStyles = `
  @keyframes ripple-expand {
    0% {
      opacity: 1;
      transform: scale(0);
    }
    100% {
      opacity: 0;
      transform: scale(4);
    }
  }
`;

if (typeof document !== 'undefined' && !document.getElementById('ripple-styles')) {
  const styleElement = document.createElement('style');
  styleElement.id = 'ripple-styles';
  styleElement.textContent = rippleStyles;
  document.head.appendChild(styleElement);
}

const logger = createLogger('RippleEffect');

interface RippleInfo {
  id: string;
  x: number;
  y: number;
  size: number;
}

interface RippleEffectProps {
  /** Duration of ripple animation in milliseconds */
  duration?: number;
  color?: string;
  /** Maximum number of concurrent ripples */
  maxRipples?: number;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
  /** Click handler that triggers ripple */
  onClick?: (event: React.MouseEvent | React.TouchEvent) => void;
}

export const RippleEffect: React.FC<RippleEffectProps> = ({
  duration = 600,
  color = 'hsl(var(--primary) / 0.25)',
  maxRipples = 3,
  disabled = false,
  children,
  className = '',
  onClick,
}) => {
  const [ripples, setRipples] = useState<RippleInfo[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const rippleIdCounter = useRef(0);

  const createRipple = useCallback(
    (event: React.PointerEvent) => {
      if (disabled || !containerRef.current) return;

      const container = containerRef.current;
      const rect = container.getBoundingClientRect();

      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      // Calculate ripple size (diameter should cover the entire container)
      const size =
        Math.max(
          Math.sqrt(Math.pow(x, 2) + Math.pow(y, 2)),
          Math.sqrt(Math.pow(rect.width - x, 2) + Math.pow(y, 2)),
          Math.sqrt(Math.pow(x, 2) + Math.pow(rect.height - y, 2)),
          Math.sqrt(Math.pow(rect.width - x, 2) + Math.pow(rect.height - y, 2))
        ) * 2;

      const rippleId = `ripple-${rippleIdCounter.current++}`;
      const newRipple: RippleInfo = { id: rippleId, x, y, size };

      logger.debug('Creating ripple effect', {
        x,
        y,
        size,
        containerWidth: rect.width,
        containerHeight: rect.height,
      });

      setRipples(prev => {
        const updated = [...prev, newRipple];
        return updated.slice(-maxRipples);
      });

      setTimeout(() => {
        setRipples(prev => prev.filter(ripple => ripple.id !== rippleId));
      }, duration);

      // Call onClick handler if provided
      onClick?.(event);
    },
    [disabled, duration, maxRipples, onClick]
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent) => {
      createRipple(event);
    },
    [createRipple]
  );

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      onPointerDown={handlePointerDown}
    >
      {children}

      {ripples.map(ripple => (
        <span
          key={ripple.id}
          className="pointer-events-none absolute rounded-full"
          style={{
            left: ripple.x - ripple.size / 2,
            top: ripple.y - ripple.size / 2,
            width: ripple.size,
            height: ripple.size,
            backgroundColor: color,
            animation: `ripple-expand ${duration}ms cubic-bezier(0.4, 0, 0.2, 1) forwards`,
          }}
        />
      ))}
    </div>
  );
};
