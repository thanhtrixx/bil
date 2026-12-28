import { describe, expect, it } from 'vitest';
import {
  advanceTurnRing,
  createSimultaneousCollector,
  createTurnRing,
  eliminateFromTurnRing,
  getActiveTurnPlayers,
  getCurrentTurnPlayer,
  getPendingPlayerIds,
  isSimultaneousComplete,
  reverseTurnRing,
  submitSimultaneousAction,
} from '../turnKit';

describe('@bil/game-core TurnRing', () => {
  it('advances clockwise, wraps around, and handles skips', () => {
    let ring = createTurnRing(['p1', 'p2', 'p3', 'p4']);
    expect(getCurrentTurnPlayer(ring)).toBe('p1');

    ring = advanceTurnRing(ring);
    expect(getCurrentTurnPlayer(ring)).toBe('p2');

    ring = advanceTurnRing(ring, 2); // skip p3 -> land on p4
    expect(getCurrentTurnPlayer(ring)).toBe('p4');

    ring = advanceTurnRing(ring); // wrap -> p1
    expect(getCurrentTurnPlayer(ring)).toBe('p1');

    // Non-positive steps are a no-op
    expect(advanceTurnRing(ring, 0)).toBe(ring);
  });

  it('reverses direction cleanly and advances counter-clockwise', () => {
    let ring = createTurnRing(['p1', 'p2', 'p3', 'p4'], 1);
    expect(getCurrentTurnPlayer(ring)).toBe('p2');

    ring = reverseTurnRing(ring);
    expect(ring.direction).toBe(-1);
    expect(getCurrentTurnPlayer(ring)).toBe('p2');

    ring = advanceTurnRing(ring);
    expect(getCurrentTurnPlayer(ring)).toBe('p1');

    ring = advanceTurnRing(ring);
    expect(getCurrentTurnPlayer(ring)).toBe('p4');

    ring = reverseTurnRing(ring);
    expect(ring.direction).toBe(1);
  });

  it('eliminates players, advances if current eliminated, and skips eliminated seats', () => {
    let ring = createTurnRing(['p1', 'p2', 'p3']);
    ring = eliminateFromTurnRing(ring, 'p2');
    expect(getActiveTurnPlayers(ring)).toEqual(['p1', 'p3']);
    expect(getCurrentTurnPlayer(ring)).toBe('p1');

    ring = advanceTurnRing(ring);
    expect(getCurrentTurnPlayer(ring)).toBe('p3');

    // Eliminating current player advances cursor to next active
    ring = eliminateFromTurnRing(ring, 'p3');
    expect(getCurrentTurnPlayer(ring)).toBe('p1');

    // Eliminating unknown or already eliminated player is a no-op
    expect(eliminateFromTurnRing(ring, 'unknown')).toBe(ring);
    expect(eliminateFromTurnRing(ring, 'p3')).toBe(ring);

    // Eliminating last player yields null current player
    ring = eliminateFromTurnRing(ring, 'p1');
    expect(getCurrentTurnPlayer(ring)).toBeNull();
    expect(getActiveTurnPlayers(ring)).toEqual([]);
    expect(advanceTurnRing(ring)).toBe(ring);
  });

  it('handles empty player list and negative startIndex safely', () => {
    const empty = createTurnRing([]);
    expect(getCurrentTurnPlayer(empty)).toBeNull();

    const wrapped = createTurnRing(['p1', 'p2', 'p3'], -1);
    expect(getCurrentTurnPlayer(wrapped)).toBe('p3');
  });
});

describe('@bil/game-core SimultaneousCollector', () => {
  it('tracks submissions, deduplicates expected IDs, ignores unknown actors, and detects completion', () => {
    let collector = createSimultaneousCollector<string>(['p1', 'p2', 'p2', 'p3']);
    expect(getPendingPlayerIds(collector)).toEqual(['p1', 'p2', 'p3']);
    expect(isSimultaneousComplete(collector)).toBe(false);

    // Unknown player ignored
    expect(submitSimultaneousAction(collector, 'outsider', 'bet')).toBe(collector);

    collector = submitSimultaneousAction(collector, 'p2', 'deer');
    expect(getPendingPlayerIds(collector)).toEqual(['p1', 'p3']);

    // Overwriting existing submission is allowed before lock
    collector = submitSimultaneousAction(collector, 'p2', 'crab');
    expect(collector.submissions.p2).toBe('crab');

    collector = submitSimultaneousAction(collector, 'p1', 'gourd');
    collector = submitSimultaneousAction(collector, 'p3', 'fish');
    expect(isSimultaneousComplete(collector)).toBe(true);
    expect(getPendingPlayerIds(collector)).toEqual([]);
  });
});
