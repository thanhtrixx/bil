import { useEffect, useRef, useState } from 'react';

/** Props for the animated numeric display with floating delta indicator. */
export interface AnimatedNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  durationMs?: number;
}

interface FloatingDelta {
  id: number;
  amount: number;
}

function formatDeltaText(amount: number, prefix: string, suffix: string): string {
  const sign = amount > 0 ? '+' : '-';
  return `${sign}${prefix}${Math.abs(amount).toLocaleString()}${suffix}`;
}

/** Smoothly animated numeric display with directional flash and floating delta badge. */
export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  className = '',
  durationMs = 380,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  const [delta, setDelta] = useState<FloatingDelta | null>(null);

  const currentRef = useRef(value);
  const prevTargetRef = useRef(value);
  const deltaIdRef = useRef(0);
  const flashTimerRef = useRef<number | null>(null);
  const deltaTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (deltaTimerRef.current !== null) window.clearTimeout(deltaTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const prevTarget = prevTargetRef.current;
    if (prevTarget === value) return;
    prevTargetRef.current = value;

    const diff = value - prevTarget;
    const startVal = currentRef.current;
    const direction = diff > 0 ? 'up' : 'down';

    setFlash(direction);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash(null), 650);

    deltaIdRef.current += 1;
    setDelta({ id: deltaIdRef.current, amount: diff });
    if (deltaTimerRef.current !== null) window.clearTimeout(deltaTimerRef.current);
    deltaTimerRef.current = window.setTimeout(() => setDelta(null), 900);

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - (1 - progress) ** 3;
      const next = Math.round(startVal + (value - startVal) * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  const flashClass =
    flash === 'up'
      ? 'text-emerald-200 scale-105'
      : flash === 'down'
        ? 'text-rose-300 scale-105'
        : '';

  const deltaToneClass =
    delta && delta.amount > 0
      ? 'border-emerald-300/60 bg-emerald-950/95 text-emerald-200 shadow-emerald-900/50'
      : 'border-rose-300/60 bg-rose-950/95 text-rose-200 shadow-rose-900/50';

  return (
    <span className="relative inline-block">
      <span
        className={`inline-block tabular-nums transition-transform duration-150 ${className} ${flashClass}`.trim()}
      >
        {prefix}
        {displayValue.toLocaleString()}
        {suffix}
      </span>
      {delta && (
        <span
          key={delta.id}
          aria-hidden="true"
          className={`animate-float-up-fade game-font-display pointer-events-none absolute -top-5 left-1/2 z-20 -translate-x-1/2 rounded-full border px-1.5 py-0.5 text-[10px] leading-none font-extrabold whitespace-nowrap tabular-nums shadow-md ${deltaToneClass}`}
        >
          {formatDeltaText(delta.amount, prefix, suffix)}
        </span>
      )}
    </span>
  );
}
