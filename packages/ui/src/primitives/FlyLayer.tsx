import { clamp } from '@bil/shared';
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';

/** Projectile visual kind rendered by the FLIP FlyLayer overlay. */
export type FlyProjectileKind = 'chip' | 'card' | 'ball';

/** Visual color tone for a flying card, chip, or ball projectile. */
export type FlyProjectileTone = 'gold' | 'crimson' | 'emerald' | 'blue' | 'neutral';

/** Endpoint accepted by triggerFly: DOM element, data-testid/CSS selector, or viewport point. */
export type FlyAnchor = HTMLElement | string | { readonly x: number; readonly y: number } | null;

/** Descriptor for launching one or more animated FLIP projectiles across the viewport. */
export interface FlySpec {
  from: FlyAnchor;
  to: FlyAnchor;
  kind: FlyProjectileKind;
  label?: string;
  tone?: FlyProjectileTone;
  count?: number;
  durationMs?: number;
}

interface ActiveFlyItem {
  id: number;
  fromX: number;
  fromY: number;
  dx: number;
  dy: number;
  arcLift: number;
  spinDeg: number;
  kind: FlyProjectileKind;
  label?: string;
  tone: FlyProjectileTone;
  durationMs: number;
  delayMs: number;
}

const FLY_TONE_CLASSES: Record<FlyProjectileTone, string> = {
  gold: 'border-yellow-100 bg-gradient-to-b from-amber-300 to-amber-600 text-red-950',
  crimson: 'border-rose-100 bg-gradient-to-b from-rose-500 to-red-800 text-white',
  emerald: 'border-emerald-100 bg-gradient-to-b from-emerald-400 to-emerald-700 text-white',
  blue: 'border-sky-100 bg-gradient-to-b from-sky-400 to-blue-700 text-white',
  neutral: 'border-stone-300 bg-gradient-to-b from-amber-50 to-stone-200 text-stone-900',
};

const FLY_SHAPE_CLASSES: Record<FlyProjectileKind, string> = {
  chip: 'h-9 w-9 rounded-full border-2 text-[10px] font-black shadow-[0_6px_14px_rgba(0,0,0,0.45)]',
  card: 'h-16 w-11 rounded-lg border-2 text-xs font-black shadow-[0_10px_22px_rgba(0,0,0,0.5)]',
  ball: 'h-10 w-10 rounded-full border-2 text-xs font-black shadow-[0_8px_18px_rgba(0,0,0,0.48)]',
};

function resolveAnchorPoint(anchor: FlyAnchor): { x: number; y: number } | null {
  if (!anchor || typeof window === 'undefined') return null;
  if (typeof anchor === 'string') {
    const el =
      document.querySelector<HTMLElement>(`[data-testid="${anchor}"]`) ??
      document.querySelector<HTMLElement>(anchor);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  if ('x' in anchor && 'y' in anchor) {
    return { x: anchor.x, y: anchor.y };
  }
  const rect = anchor.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function FlyProjectileNode({
  item,
  onDone,
}: {
  item: ActiveFlyItem;
  onDone: (id: number) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') {
      onDone(item.id);
      return;
    }
    const midX = item.dx * 0.5;
    const midY = item.dy * 0.5 - item.arcLift;
    const anim = el.animate(
      [
        {
          transform: 'translate3d(-50%, -50%, 0) scale(0.92) rotate(0deg)',
          opacity: 0.95,
        },
        {
          transform: `translate3d(calc(-50% + ${midX}px), calc(-50% + ${midY}px), 0) scale(1.12) rotate(${item.spinDeg * 0.5}deg)`,
          opacity: 1,
          offset: 0.52,
        },
        {
          transform: `translate3d(calc(-50% + ${item.dx}px), calc(-50% + ${item.dy}px), 0) scale(0.84) rotate(${item.spinDeg}deg)`,
          opacity: 0.12,
        },
      ],
      {
        duration: item.durationMs,
        delay: item.delayMs,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
      },
    );
    anim.onfinish = () => onDone(item.id);
    anim.oncancel = () => onDone(item.id);
    return () => {
      anim.cancel();
    };
  }, [item, onDone]);

  const style: CSSProperties = {
    left: `${item.fromX}px`,
    top: `${item.fromY}px`,
  };
  return (
    <div
      ref={ref}
      style={style}
      className={`fixed flex items-center justify-center ${FLY_SHAPE_CLASSES[item.kind]} ${FLY_TONE_CLASSES[item.tone]}`}
    >
      {item.label ?? ''}
    </div>
  );
}

/** Props for rendering the fixed viewport overlay hosting active FLIP projectiles. */
export interface FlyLayerOverlayProps {
  items: readonly ActiveFlyItem[];
  onDone: (id: number) => void;
}

/** Non-interactive fixed overlay displaying flying cards, chips, and balls across game tables. */
export function FlyLayerOverlay({ items, onDone }: FlyLayerOverlayProps) {
  if (items.length === 0) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {items.map((item) => (
        <FlyProjectileNode key={item.id} item={item} onDone={onDone} />
      ))}
    </div>
  );
}

function resolveArcLift(kind: FlyProjectileKind): number {
  if (kind === 'chip') return 42;
  return kind === 'ball' ? 54 : 36;
}

function buildFlyItems(spec: FlySpec, nextId: () => number): ActiveFlyItem[] {
  if (prefersReducedMotion()) return [];
  const fromPt = resolveAnchorPoint(spec.from);
  const toPt = resolveAnchorPoint(spec.to);
  if (!fromPt || !toPt) return [];

  const count = clamp(spec.count ?? 1, 1, 5);
  const durationMs = spec.durationMs ?? 460;
  const tone = spec.tone ?? (spec.kind === 'card' ? 'neutral' : 'gold');
  const arcLift = resolveArcLift(spec.kind);

  return Array.from({ length: count }, (_, idx) => {
    const offsetX = (idx - (count - 1) / 2) * 14;
    const spinDeg = spec.kind === 'card' ? (idx % 2 === 0 ? 14 : -14) : 160;
    return {
      id: nextId(),
      fromX: fromPt.x + offsetX,
      fromY: fromPt.y,
      dx: toPt.x - (fromPt.x + offsetX),
      dy: toPt.y - fromPt.y,
      arcLift,
      spinDeg,
      kind: spec.kind,
      label: spec.label,
      tone,
      durationMs,
      delayMs: idx * 55,
    };
  });
}

/** Manage zero-dependency Web Animations API FLIP projectiles between DOM elements or selectors. */
export function useFlyLayer() {
  const [items, setItems] = useState<ActiveFlyItem[]>([]);
  const seqRef = useRef(0);

  const handleDone = useCallback((id: number) => {
    setItems((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  const triggerFly = useCallback((spec: FlySpec) => {
    const spawned = buildFlyItems(spec, () => {
      seqRef.current += 1;
      return seqRef.current;
    });
    if (spawned.length > 0) setItems((prev) => [...prev.slice(-12), ...spawned]);
  }, []);

  return {
    items,
    triggerFly,
    handleDone,
  };
}
