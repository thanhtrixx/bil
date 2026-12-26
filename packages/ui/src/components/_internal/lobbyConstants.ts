import type { MapId, TokenKind } from '@bil/engine';

/** Ordered list of selectable 3D board token identifiers. */
export const TOKEN_KINDS: readonly TokenKind[] = [
  'tophat',
  'car',
  'ship',
  'crown',
  'rocket',
  'gem',
];

/** Ordered palette of player accent colors used in offline and online lobbies. */
export const PLAYER_COLORS: readonly string[] = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
];

/** Ordered list of playable Monopoly board editions. */
export const MAP_IDS: readonly MapId[] = ['vietnam', 'international'];

/** Supported max-turn house-rule presets shared by offline and online lobbies. */
export const MAX_TURN_OPTIONS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: '∞' },
  { value: 40, label: '40' },
  { value: 60, label: '60' },
  { value: 80, label: '80' },
];

/** Return the next item after current in a non-empty readonly list, wrapping around. */
export function cycleNext<T>(items: readonly T[], current: T): T {
  const idx = items.indexOf(current);
  return items[(idx + 1) % items.length]!;
}
