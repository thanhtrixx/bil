import { type MatchPlayerSeat, normalizeSeed, rollDie, verifyGameDefinition } from '@bil/game-core';
import { PLAYER_COLORS } from '@bil/shared';
import { describe, expect, it } from 'vitest';
import { chooseBauCuaBotCommand, chooseBauCuaTimeoutCommand } from '../bot';
import { bauCuaGameDefinition } from '../definition';
import {
  applyBauCuaCommand,
  createInitialBauCuaState,
  getBauCuaActingPlayerIds,
  getBauCuaLegalCommandTypes,
  projectBauCuaStateForPlayer,
} from '../rules';
import {
  BAU_CUA_MASCOTS,
  type BauCuaCommand,
  BauCuaCommandSchema,
  type BauCuaGameConfig,
  type BauCuaMascot,
  type BauCuaPlayerView,
  type BauCuaState,
} from '../types';

function makeSeats(count: number): MatchPlayerSeat[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isBot: idx > 0,
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length]!,
  }));
}

function initGame(playerCount: number, seed = 42, config: Partial<BauCuaGameConfig> = {}) {
  return createInitialBauCuaState({
    seed,
    players: makeSeats(playerCount),
    config: { startingChips: 1000, maxRounds: 10, ...config },
  }).state;
}

function runCmd(state: BauCuaState, command: BauCuaCommand): BauCuaState {
  const result = applyBauCuaCommand(state, command);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function predictDiceForSeed(seed: number): readonly [BauCuaMascot, BauCuaMascot, BauCuaMascot] {
  const s0 = normalizeSeed(seed);
  const d1 = rollDie(s0, BAU_CUA_MASCOTS.length);
  const d2 = rollDie(d1.nextState, BAU_CUA_MASCOTS.length);
  const d3 = rollDie(d2.nextState, BAU_CUA_MASCOTS.length);
  return [BAU_CUA_MASCOTS[d1.die - 1]!, BAU_CUA_MASCOTS[d2.die - 1]!, BAU_CUA_MASCOTS[d3.die - 1]!];
}

function findSeedWithMatchCount(target: BauCuaMascot, desiredCount: number): number {
  for (let seed = 1; seed < 50_000; seed++) {
    const dice = predictDiceForSeed(seed);
    if (dice.filter((die) => die === target).length === desiredCount) return seed;
  }
  throw new Error(`No seed found with ${desiredCount} matches for ${target}`);
}

function chooseStepCommand(state: BauCuaState, actorId: string): BauCuaCommand | null {
  if (state.phase === 'REVEALED') return chooseBauCuaTimeoutCommand(state, actorId);
  return chooseBauCuaBotCommand(state, actorId);
}

function playSimultaneousMatch(playerCount: number, maxRounds: number, seed: number): BauCuaState {
  let state = initGame(playerCount, seed, { startingChips: 500, maxRounds });
  let steps = 0;
  while (bauCuaGameDefinition.isGameOver(state) === null && steps < 400) {
    const acting = getBauCuaActingPlayerIds(state);
    expect(acting.length).toBeGreaterThan(0);
    for (const actorId of acting) {
      const cmd = chooseStepCommand(state, actorId);
      expect(cmd).not.toBeNull();
      if (!cmd) throw new Error(`No command returned for ${actorId} in phase ${state.phase}`);
      state = runCmd(state, cmd);
      steps += 1;
    }
  }
  return state;
}

function hasKeyDeep(value: unknown, targetKey: string): boolean {
  if (typeof value !== 'object' || value === null) return false;
  if (Array.isArray(value)) return value.some((item) => hasKeyDeep(item, targetKey));
  if (Object.hasOwn(value, targetKey)) return true;
  return Object.values(value).some((nested) => hasKeyDeep(nested, targetKey));
}

function checkNoRngLeak(
  _state: BauCuaState,
  _viewerId: string,
  projected: BauCuaPlayerView,
): string | null {
  return hasKeyDeep(projected, 'rngState') ? 'rngState leaked in player view' : null;
}

describe('Bầu Cua betting validation & ledger', () => {
  it('places multiple bets, merges same mascot, and clears with full refund', () => {
    let state = initGame(2, 100);
    state = runCmd(state, { type: 'PLACE_BET', playerId: 'p1', mascot: 'bau', amount: 200 });
    state = runCmd(state, { type: 'PLACE_BET', playerId: 'p1', mascot: 'bau', amount: 150 });
    state = runCmd(state, { type: 'PLACE_BET', playerId: 'p1', mascot: 'cua', amount: 100 });

    expect(state.ledger.balances.p1).toBe(550);
    expect(state.ledger.bets.p1).toEqual([
      { slot: 'bau', amount: 350 },
      { slot: 'cua', amount: 100 },
    ]);

    state = runCmd(state, { type: 'CLEAR_BETS', playerId: 'p1' });
    expect(state.ledger.balances.p1).toBe(1000);
    expect(state.ledger.bets.p1).toEqual([]);
  });

  it('rejects insufficient balance, bets after lock, clears after lock, and double locks', () => {
    let state = initGame(2, 101);
    const tooHigh = applyBauCuaCommand(state, {
      type: 'PLACE_BET',
      playerId: 'p1',
      mascot: 'tom',
      amount: 1001,
    });
    expect(tooHigh.ok).toBe(false);

    state = runCmd(state, { type: 'PLACE_BET', playerId: 'p1', mascot: 'tom', amount: 100 });
    state = runCmd(state, { type: 'LOCK_BET', playerId: 'p1' });

    expect(
      applyBauCuaCommand(state, { type: 'PLACE_BET', playerId: 'p1', mascot: 'ca', amount: 50 }).ok,
    ).toBe(false);
    expect(applyBauCuaCommand(state, { type: 'CLEAR_BETS', playerId: 'p1' }).ok).toBe(false);
    expect(applyBauCuaCommand(state, { type: 'LOCK_BET', playerId: 'p1' }).ok).toBe(false);
    expect(getBauCuaLegalCommandTypes(state, 'p1')).toEqual([]);
  });

  it('rejects zero, negative, float amounts and invalid mascots via BauCuaCommandSchema', () => {
    const base = { type: 'PLACE_BET', playerId: 'p1', mascot: 'bau' };
    expect(BauCuaCommandSchema.safeParse({ ...base, amount: 100 }).success).toBe(true);
    expect(BauCuaCommandSchema.safeParse({ ...base, amount: 0 }).success).toBe(false);
    expect(BauCuaCommandSchema.safeParse({ ...base, amount: -50 }).success).toBe(false);
    expect(BauCuaCommandSchema.safeParse({ ...base, amount: 12.5 }).success).toBe(false);
    expect(BauCuaCommandSchema.safeParse({ ...base, mascot: 'dragon', amount: 100 }).success).toBe(
      false,
    );
  });
});

describe('Bầu Cua reveal payout math (0x, 1x, 2x, 3x)', () => {
  it.each([0, 1, 2, 3])('settles exact payout for %ix mascot match', (matches) => {
    const seed = findSeedWithMatchCount('bau', matches);
    let state = initGame(2, seed, { startingChips: 1000, maxRounds: 5 });
    state = runCmd(state, { type: 'PLACE_BET', playerId: 'p1', mascot: 'bau', amount: 100 });
    state = runCmd(state, { type: 'LOCK_BET', playerId: 'p1' });
    const revealed = applyBauCuaCommand(state, { type: 'LOCK_BET', playerId: 'p2' });
    expect(revealed.ok).toBe(true);
    if (!revealed.ok) return;

    const expectedPayout = matches === 0 ? 0 : 100 * (1 + matches);
    const expectedDelta = expectedPayout - 100;
    expect(revealed.state.phase).toBe('REVEALED');
    expect(revealed.state.lastDice).toEqual(predictDiceForSeed(seed));
    expect(revealed.state.lastPayouts.p1).toBe(expectedPayout);
    expect(revealed.state.lastDeltas.p1).toBe(expectedDelta);
    expect(revealed.state.ledger.balances.p1).toBe(1000 + expectedDelta);
    expect(revealed.state.lastRoundBets.p1).toEqual([{ slot: 'bau', amount: 100 }]);
    expect(revealed.events.map((e) => e.type)).toEqual([
      'BAU_CUA_PLAYER_LOCKED',
      'BAU_CUA_ROUND_REVEALED',
    ]);
  });
});

describe('Bầu Cua progression, broke players, game over, and projection', () => {
  it('excludes broke players from the next round lockCollector and ends on maxRounds with ties', () => {
    const losingSeed = findSeedWithMatchCount('nai', 0);
    let state = initGame(2, losingSeed, { startingChips: 500, maxRounds: 2 });
    state = runCmd(state, { type: 'PLACE_BET', playerId: 'p1', mascot: 'nai', amount: 500 });
    state = runCmd(state, { type: 'LOCK_BET', playerId: 'p1' });
    state = runCmd(state, { type: 'LOCK_BET', playerId: 'p2' });

    expect(state.phase).toBe('REVEALED');
    expect(state.ledger.balances.p1).toBe(0);
    expect(state.ledger.balances.p2).toBe(500);

    state = runCmd(state, { type: 'NEXT_ROUND', playerId: 'p2' });
    expect(state.round).toBe(2);
    expect(state.phase).toBe('BETTING');
    expect(state.lastDice).toBeNull();
    expect(state.lockCollector.expectedPlayerIds).toEqual(['p2']);
    expect(getBauCuaActingPlayerIds(state)).toEqual(['p2']);
    expect(getBauCuaLegalCommandTypes(state, 'p1')).toEqual([]);

    state = runCmd(state, { type: 'LOCK_BET', playerId: 'p2' });
    expect(state.phase).toBe('GAME_OVER');
    expect(bauCuaGameDefinition.isGameOver(state)?.winnerIds).toEqual(['p2']);
  });

  it('supports tied winners at maxRounds and ends immediately if everyone goes broke', () => {
    let tied = initGame(2, 7, { startingChips: 400, maxRounds: 1 });
    tied = runCmd(tied, { type: 'LOCK_BET', playerId: 'p1' });
    tied = runCmd(tied, { type: 'LOCK_BET', playerId: 'p2' });
    expect(tied.phase).toBe('GAME_OVER');
    expect(tied.winnerIds).toEqual(['p1', 'p2']);

    const brokeSeed = findSeedWithMatchCount('ga', 0);
    let broke = initGame(2, brokeSeed, { startingChips: 300, maxRounds: 5 });
    broke = runCmd(broke, { type: 'PLACE_BET', playerId: 'p1', mascot: 'ga', amount: 300 });
    broke = runCmd(broke, { type: 'PLACE_BET', playerId: 'p2', mascot: 'ga', amount: 300 });
    broke = runCmd(broke, { type: 'LOCK_BET', playerId: 'p1' });
    broke = runCmd(broke, { type: 'LOCK_BET', playerId: 'p2' });
    expect(broke.phase).toBe('GAME_OVER');
    expect(bauCuaGameDefinition.isGameOver(broke)?.reason).toBe('ALL_PLAYERS_BROKE');
  });

  it('strips rngState in player view, enforces timer policies, and handles timeouts safely', () => {
    let state = initGame(2, 55, { maxRounds: 3 });
    expect(bauCuaGameDefinition.getTimerPolicy?.(state, state.config)).toEqual({
      durationSeconds: 25,
      allowExtend: false,
    });
    expect(chooseBauCuaTimeoutCommand(state, 'p1')).toEqual({ type: 'LOCK_BET', playerId: 'p1' });

    const view = projectBauCuaStateForPlayer(state, 'spectator');
    expect(Object.hasOwn(view, 'rngState')).toBe(false);
    expect(view.pendingPlayerIds).toEqual(['p1', 'p2']);
    expect(view.lockedPlayerIds).toEqual([]);
    expect(view.scores).toEqual({ p1: 1000, p2: 1000 });

    state = runCmd(state, { type: 'LOCK_BET', playerId: 'p1' });
    expect(chooseBauCuaTimeoutCommand(state, 'p1')).toBeNull();
    state = runCmd(state, { type: 'LOCK_BET', playerId: 'p2' });
    expect(bauCuaGameDefinition.getTimerPolicy?.(state, state.config)).toEqual({
      durationSeconds: 10,
      allowExtend: false,
      autoAdvance: true,
    });
    expect(chooseBauCuaBotCommand(state, 'p1')).toBeNull();
    expect(chooseBauCuaBotCommand(state, 'p2')).toBeNull();
    expect(hasKeyDeep(projectBauCuaStateForPlayer(state, 'p1'), 'rngState')).toBe(false);
    expect(chooseBauCuaTimeoutCommand(state, 'p1')).toEqual({ type: 'NEXT_ROUND', playerId: 'p1' });
  });

  it('picks varied bot mascots independently of rngState and skips nothing in REVEALED', () => {
    const stateA = initGame(6, 101);
    const stateB = { ...stateA, rngState: 987654321 };
    const mascotsA = stateA.players.map((p) => {
      const cmd = chooseBauCuaBotCommand(stateA, p.id);
      expect(cmd?.type).toBe('PLACE_BET');
      return cmd?.type === 'PLACE_BET' ? cmd.mascot : null;
    });
    const mascotsB = stateB.players.map((p) => {
      const cmd = chooseBauCuaBotCommand(stateB, p.id);
      return cmd?.type === 'PLACE_BET' ? cmd.mascot : null;
    });
    expect(mascotsA).toEqual(mascotsB);
    expect(new Set(mascotsA).size).toBeGreaterThan(2);
  });
});

describe('Bầu Cua compliance & multi-actor simulation', () => {
  it('passes verifyGameDefinition fuzz and determinism checks', () => {
    const report = verifyGameDefinition(bauCuaGameDefinition, {
      playerCount: 4,
      fuzzMatches: 15,
      maxCommandsPerMatch: 200,
      chooseCommand: chooseStepCommand,
      checkSecretLeak: checkNoRngLeak,
    });
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.totalCommandsApplied).toBeGreaterThan(100);
  });

  it.each([2, 4, 8])('completes full simultaneous matches for %i players', (playerCount) => {
    const finalState = playSimultaneousMatch(playerCount, 6, 900 + playerCount);
    const over = bauCuaGameDefinition.isGameOver(finalState);
    expect(over).not.toBeNull();
    expect(over?.winnerIds.length).toBeGreaterThanOrEqual(1);
    expect(finalState.phase).toBe('GAME_OVER');
  });
});
