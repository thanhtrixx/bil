/** Step direction around a TurnRing: 1 for clockwise, -1 for counter-clockwise. */
export type TurnDirection = 1 | -1;

/** Immutable turn-order state supporting clockwise/reverse flow, skips, and player elimination. */
export interface TurnRingState {
  readonly order: readonly string[];
  readonly currentIndex: number;
  readonly direction: TurnDirection;
  readonly eliminatedIds: readonly string[];
}

/** Create a normalized TurnRingState from an ordered list of player IDs. */
export function createTurnRing(
  playerIds: readonly string[],
  startIndex = 0,
  direction: TurnDirection = 1,
): TurnRingState {
  const order = [...playerIds];
  const safeIndex =
    order.length === 0 ? 0 : ((startIndex % order.length) + order.length) % order.length;
  return {
    order,
    currentIndex: safeIndex,
    direction,
    eliminatedIds: [],
  };
}

/** Return the ordered list of non-eliminated player IDs still participating in the TurnRing. */
export function getActiveTurnPlayers(ring: TurnRingState): string[] {
  const eliminated = new Set(ring.eliminatedIds);
  return ring.order.filter((id) => !eliminated.has(id));
}

/** Return the currently active player ID in the TurnRing, or null if no active players remain. */
export function getCurrentTurnPlayer(ring: TurnRingState): string | null {
  const current = ring.order[ring.currentIndex];
  if (current === undefined) return null;
  return ring.eliminatedIds.includes(current) ? null : current;
}

function stepToNextActiveIndex(
  order: readonly string[],
  eliminated: ReadonlySet<string>,
  startIndex: number,
  direction: TurnDirection,
): number {
  const len = order.length;
  let idx = startIndex;
  for (let probe = 0; probe < len; probe++) {
    idx = (idx + direction + len) % len;
    if (!eliminated.has(order[idx]!)) return idx;
  }
  return startIndex;
}

/** Advance the TurnRing by the given number of active-player steps (default 1) in its current direction. */
export function advanceTurnRing(ring: TurnRingState, steps = 1): TurnRingState {
  if (steps <= 0) return ring;
  const eliminated = new Set(ring.eliminatedIds);
  const activeCount = ring.order.length - eliminated.size;
  if (activeCount <= 0) return ring;

  let idx = ring.currentIndex;
  const normalizedSteps = steps % activeCount || activeCount;
  for (let s = 0; s < normalizedSteps; s++) {
    idx = stepToNextActiveIndex(ring.order, eliminated, idx, ring.direction);
  }
  return { ...ring, currentIndex: idx };
}

/** Flip TurnRing direction between clockwise (1) and counter-clockwise (-1) without moving the cursor. */
export function reverseTurnRing(ring: TurnRingState): TurnRingState {
  return {
    ...ring,
    direction: ring.direction === 1 ? -1 : 1,
  };
}

/** Mark a player as eliminated in the TurnRing and advance the cursor if they held the current turn. */
export function eliminateFromTurnRing(ring: TurnRingState, playerId: string): TurnRingState {
  if (!ring.order.includes(playerId) || ring.eliminatedIds.includes(playerId)) {
    return ring;
  }
  const eliminatedIds = [...ring.eliminatedIds, playerId];
  const eliminated = new Set(eliminatedIds);
  const currentId = ring.order[ring.currentIndex];
  const nextIndex =
    currentId === playerId && eliminated.size < ring.order.length
      ? stepToNextActiveIndex(ring.order, eliminated, ring.currentIndex, ring.direction)
      : ring.currentIndex;
  return { ...ring, currentIndex: nextIndex, eliminatedIds };
}

/** Immutable collector tracking simultaneous submissions (bets, votes, night actions, discards). */
export interface SimultaneousCollector<TAction> {
  readonly expectedPlayerIds: readonly string[];
  readonly submissions: Readonly<Record<string, TAction>>;
}

/** Initialize a SimultaneousCollector awaiting one submission from each expected player ID. */
export function createSimultaneousCollector<TAction>(
  expectedPlayerIds: readonly string[],
): SimultaneousCollector<TAction> {
  return {
    expectedPlayerIds: Array.from(new Set(expectedPlayerIds)),
    submissions: {},
  };
}

/** Record or update an expected player's submission; ignores unknown player IDs safely. */
export function submitSimultaneousAction<TAction>(
  collector: SimultaneousCollector<TAction>,
  playerId: string,
  action: TAction,
): SimultaneousCollector<TAction> {
  if (!collector.expectedPlayerIds.includes(playerId)) return collector;
  return {
    ...collector,
    submissions: { ...collector.submissions, [playerId]: action },
  };
}

/** Return expected player IDs who have not yet submitted an action in the collector. */
export function getPendingPlayerIds<TAction>(collector: SimultaneousCollector<TAction>): string[] {
  return collector.expectedPlayerIds.filter((id) => !Object.hasOwn(collector.submissions, id));
}

/** Return true once every expected player has submitted an action. */
export function isSimultaneousComplete<TAction>(
  collector: SimultaneousCollector<TAction>,
): boolean {
  return getPendingPlayerIds(collector).length === 0;
}
