import { GameIcon } from './GameIcons';

/** Props for rendering a street tile's house or hotel count badge. */
export interface BuildingBadgeProps {
  houses: number;
}

const HOUSE_PIPS = [1, 2, 3, 4] as const;

/** Render standardized tabletop SVG house or hotel pips for a street tile. */
export function BuildingBadge({ houses }: BuildingBadgeProps) {
  if (houses <= 0) return null;
  if (houses === 5) {
    return (
      <span
        role="img"
        aria-label="Hotel"
        title="Hotel"
        className="inline-flex items-center rounded border border-rose-400/50 bg-gradient-to-b from-rose-500/35 to-rose-700/45 px-1 py-0.5 text-rose-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_1px_2px_rgba(0,0,0,0.4)]"
      >
        <GameIcon name="hotel" className="h-3.5 w-3.5" />
      </span>
    );
  }
  const count = Math.min(houses, 4);
  return (
    <span
      role="img"
      aria-label={`${count} ${count === 1 ? 'house' : 'houses'}`}
      title={`${count} ${count === 1 ? 'house' : 'houses'}`}
      className="inline-flex items-center gap-0.5 rounded border border-emerald-400/45 bg-gradient-to-b from-emerald-500/30 to-emerald-800/40 px-1 py-0.5 text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_1px_2px_rgba(0,0,0,0.35)]"
    >
      {HOUSE_PIPS.slice(0, count).map((pip) => (
        <GameIcon key={pip} name="house" className="h-3 w-3" />
      ))}
    </span>
  );
}
