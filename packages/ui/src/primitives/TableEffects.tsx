import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';

/** Color palette theme for tabletop ambient atmosphere and celebratory bursts. */
export type TabletopFxTheme = 'mahogany' | 'emerald' | 'crimson';

/** Visual tone for an animated ImpactCallout shout banner. */
export type ImpactCalloutTone = 'gold' | 'rose' | 'emerald';

interface ConfettiSpec {
  left: string;
  color: string;
  dx: string;
  rot: string;
  dur: string;
  delay: string;
  shape: string;
}

const CONFETTI_COLORS: Record<TabletopFxTheme, readonly string[]> = {
  mahogany: ['#fde047', '#f59e0b', '#fb7185', '#34d399', '#fef3c7'],
  emerald: ['#34d399', '#fde047', '#38bdf8', '#fbbf24', '#ecfdf5'],
  crimson: ['#fde047', '#f59e0b', '#fb7185', '#ef4444', '#fef3c7'],
};

const CONFETTI_SPECS: readonly Omit<ConfettiSpec, 'color'>[] = Array.from(
  { length: 24 },
  (_, idx) => {
    const spread = ((idx * 37) % 100) - 50;
    const dur = 1.45 + ((idx * 19) % 10) * 0.1;
    const delay = (idx % 6) * 65;
    return {
      left: `${6 + ((idx * 41) % 88)}%`,
      dx: `${spread * 1.4}px`,
      rot: `${(idx % 2 === 0 ? 1 : -1) * (360 + (idx % 5) * 90)}deg`,
      dur: `${dur.toFixed(2)}s`,
      delay: `${delay}ms`,
      shape: idx % 3 === 0 ? 'rounded-full h-2.5 w-2.5' : 'rounded-[2px] h-2 w-3.5',
    };
  },
);

const CALLOUT_TONES: Record<ImpactCalloutTone, string> = {
  gold: 'border-yellow-200 bg-gradient-to-b from-amber-300 via-amber-500 to-orange-600 text-red-950 shadow-[0_0_40px_rgba(251,191,36,0.65)]',
  rose: 'border-rose-200 bg-gradient-to-b from-rose-500 via-red-600 to-rose-800 text-white shadow-[0_0_40px_rgba(244,63,94,0.65)]',
  emerald:
    'border-emerald-200 bg-gradient-to-b from-emerald-400 via-emerald-600 to-teal-800 text-white shadow-[0_0_40px_rgba(16,185,129,0.65)]',
};

const AMBIENT_ORB_COLORS: Record<TabletopFxTheme, readonly string[]> = {
  mahogany: ['bg-amber-300/25', 'bg-orange-400/20', 'bg-yellow-200/20'],
  emerald: ['bg-emerald-300/25', 'bg-amber-300/20', 'bg-teal-200/20'],
  crimson: ['bg-yellow-300/30', 'bg-amber-400/25', 'bg-rose-400/20'],
};

const AMBIENT_SPECS = [
  { top: '12%', left: '8%', size: 'h-24 w-24', dx: '18px', dy: '-22px', dur: '11s', delay: '0ms' },
  {
    top: '22%',
    left: '84%',
    size: 'h-28 w-28',
    dx: '-16px',
    dy: '20px',
    dur: '13s',
    delay: '-3s',
  },
  {
    top: '68%',
    left: '14%',
    size: 'h-20 w-20',
    dx: '14px',
    dy: '-16px',
    dur: '9s',
    delay: '-2s',
  },
  {
    top: '74%',
    left: '80%',
    size: 'h-32 w-32',
    dx: '-20px',
    dy: '-18px',
    dur: '14s',
    delay: '-5s',
  },
  {
    top: '44%',
    left: '48%',
    size: 'h-16 w-16',
    dx: '10px',
    dy: '-14px',
    dur: '12s',
    delay: '-1s',
  },
] as const;

/** Render a deterministic GPU-animated confetti burst for victories and big payouts. */
export function ConfettiBurst({
  theme = 'crimson',
  active = true,
}: {
  theme?: TabletopFxTheme;
  active?: boolean;
}) {
  if (!active) return null;
  const palette = CONFETTI_COLORS[theme];
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {CONFETTI_SPECS.map((spec, idx) => {
        const style = {
          left: spec.left,
          top: '-12px',
          backgroundColor: palette[idx % palette.length],
          '--confetti-dx': spec.dx,
          '--confetti-rot': spec.rot,
          '--confetti-dur': spec.dur,
          '--confetti-delay': spec.delay,
        } as CSSProperties;
        return (
          <span
            key={spec.left}
            style={style}
            className={`animate-confetti-fall absolute ${spec.shape}`}
          />
        );
      })}
    </div>
  );
}

/** Props for the transient center-table ImpactCallout shout banner. */
export interface ImpactCalloutProps {
  text: string | null;
  triggerKey: string | number;
  tone?: ImpactCalloutTone;
  durationMs?: number;
}

/** Animated pop-and-fade shout banner for dramatic moments like UNO!, KINH!, or Chặt Heo. */
export function ImpactCallout({
  text,
  triggerKey,
  tone = 'gold',
  durationMs = 1350,
}: ImpactCalloutProps) {
  const [visibleKey, setVisibleKey] = useState<string | number | null>(null);

  useEffect(() => {
    if (!text) {
      setVisibleKey(null);
      return;
    }
    setVisibleKey(triggerKey);
    const timer = window.setTimeout(() => setVisibleKey(null), durationMs);
    return () => window.clearTimeout(timer);
  }, [text, triggerKey, durationMs]);

  if (!text || visibleKey !== triggerKey) return null;
  return (
    <div
      key={triggerKey}
      role="status"
      aria-live="polite"
      className={`animate-callout-burst pointer-events-none fixed top-1/2 left-1/2 z-40 rounded-2xl border-2 px-6 py-2.5 text-center font-display text-2xl font-black tracking-wider uppercase sm:text-4xl ${CALLOUT_TONES[tone]}`}
    >
      {text}
    </div>
  );
}

/** Decorative ambient felt grain and softly drifting bokeh particles behind 2D game tables. */
export function TableBackdrop({
  theme = 'mahogany',
  className = '',
  children,
}: {
  theme?: TabletopFxTheme;
  className?: string;
  children: ReactNode;
}) {
  const orbs = AMBIENT_ORB_COLORS[theme];
  const bgMap: Record<TabletopFxTheme, string> = {
    mahogany: 'bg-[radial-gradient(circle_at_50%_26%,#3b2618_0%,#1c130d_62%,#0f0a07_100%)]',
    emerald: 'bg-[radial-gradient(circle_at_50%_25%,#124636_0%,#0a231c_62%,#06130f_100%)]',
    crimson: 'bg-[radial-gradient(circle_at_50%_22%,#8b1d18_0%,#450a0a_56%,#1b0606_100%)]',
  };

  return (
    <div
      className={`felt-grain relative min-h-dvh w-full overflow-x-hidden ${bgMap[theme]} ${className}`.trim()}
    >
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {AMBIENT_SPECS.map((orb, idx) => {
          const style = {
            top: orb.top,
            left: orb.left,
            '--drift-x': orb.dx,
            '--drift-y': orb.dy,
            '--drift-dur': orb.dur,
            '--drift-delay': orb.delay,
          } as CSSProperties;
          return (
            <span
              key={orb.top}
              style={style}
              className={`animate-ambient-drift absolute rounded-full blur-2xl ${orb.size} ${orbs[idx % orbs.length]}`}
            />
          );
        })}
      </div>
      <div className="relative z-10 flex min-h-dvh w-full flex-col">{children}</div>
    </div>
  );
}
