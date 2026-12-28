import { useEffect, useRef, useState } from 'react';

interface AnimatedCounterProps {
  value: number;
  formatter: (val: number) => string;
  durationMs?: number;
  className?: string;
}

/**
 * Smooth ease-out tabular counter for sustainability KPIs.
 */
export function AnimatedCounter({
  value,
  formatter,
  durationMs = 650,
  className = '',
}: AnimatedCounterProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (Math.abs(endVal - startVal) < 0.0001) {
      setDisplay(endVal);
      prevRef.current = endVal;
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(endVal);
      prevRef.current = endVal;
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (endVal - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };

    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(tick);

    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [value, durationMs]);

  return <span className={`font-mono tabular-nums ${className}`}>{formatter(display)}</span>;
}
