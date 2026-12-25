import { useEffect, useRef, useState } from 'react';

/**
 * Returns a ref + visibility flag that flips to true when the attached
 * element enters the viewport. Used to drive entry animations (fade-in,
 * slide-up) on long pages, not to defer data or code loading - the
 * components are still imported eagerly.
 */
export const useScrollReveal = () => {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isVisible) {
      return;
    }

    const element = ref.current;
    if (!element) return;

    if (typeof window === 'undefined' || !window.IntersectionObserver) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          if (element) {
            observer.unobserve(element);
          }
        }
      },
      {
        threshold: 0.15,
        rootMargin: '100px',
      }
    );

    observer.observe(element);

    return () => {
      if (element) {
        observer.unobserve(element);
      }
    };
  }, [isVisible]);

  return { ref, isVisible };
};
