import {
  clearPlayerBets,
  createChipLedger,
  createSimultaneousCollector,
  getPendingPlayerIds,
  getPlayerBetTotal,
  isSimultaneousComplete,
  type MatchSetup,
  mapMatchPlayers,
  normalizeSeed,
  placeChipBet,
  rollDie,
  settleChipBets,
  submitSimultaneousAction,
  type TransitionResult,
  type ViewerId,
} from '@bil/game-core';
import {
  BAU_CUA_MASCOTS,
  type BauCuaCommand,
  type BauCuaDiceRoll,
  type BauCuaEvent,
  type BauCuaGameConfig,
  BauCuaGameConfigSchema,
  type BauCuaMascot,
  type BauCuaPlayerView,
  type BauCuaState,
} from './types';

function isSeatedBauCuaPlayer(state: BauCuaState, playerId: string): boolean {
  return Object.hasOwn(state.ledger.balances, playerId);
}

function isBauCuaPlayerLocked(state: BauCuaState, playerId: string): boolean {
  return Object.hasOwn(state.lockCollector.submissions, playerId);
}

function validateBettingAction(state: BauCuaState, playerId: string): string | null {
  if (state.phase !== 'BETTING') return 'Betting is closed';
  if (!isSeatedBauCuaPlayer(state, playerId)) return 'Unknown player';
  if (!state.lockCollector.expectedPlayerIds.includes(playerId)) {
    return 'Player is not active this round';
  }
  if (isBauCuaPlayerLocked(state, playerId)) return 'Player bets are already locked';
  return null;
}

function rollBauCuaDice(rngState: number): { dice: BauCuaDiceRoll; nextState: number } {
  const first = rollDie(rngState, BAU_CUA_MASCOTS.length);
  const second = rollDie(first.nextState, BAU_CUA_MASCOTS.length);
  const third = rollDie(second.nextState, BAU_CUA_MASCOTS.length);
  return {
    dice: [
      BAU_CUA_MASCOTS[first.die - 1]!,
      BAU_CUA_MASCOTS[second.die - 1]!,
      BAU_CUA_MASCOTS[third.die - 1]!,
    ],
    nextState: third.nextState,
  };
}

function computeBauCuaWinners(balances: Readonly<Record<string, number>>): string[] {
  const entries = Object.entries(balances);
  if (entries.length === 0) return [];
  const maxBalance = Math.max(...entries.map(([, balance]) => balance));
  return entries.filter(([, balance]) => balance === maxBalance).map(([playerId]) => playerId);
}

function applyPlaceBet(
  state: BauCuaState,
  playerId: string,
  mascot: BauCuaMascot,
  amount: number,
): TransitionResult<BauCuaState, BauCuaEvent> {
  const error = validateBettingAction(state, playerId);
  if (error) return { ok: false, error };
  const result = placeChipBet(state.ledger, playerId, mascot, amount);
  if (!result.ok) return result;
  return {
    ok: true,
    state: { ...state, ledger: result.ledger },
    events: [{ type: 'BAU_CUA_BET_PLACED', playerId, mascot, amount }],
  };
}

function applyClearBets(
  state: BauCuaState,
  playerId: string,
): TransitionResult<BauCuaState, BauCuaEvent> {
  const error = validateBettingAction(state, playerId);
  if (error) return { ok: false, error };
  return {
    ok: true,
    state: { ...state, ledger: clearPlayerBets(state.ledger, playerId) },
    events: [{ type: 'BAU_CUA_BETS_CLEARED', playerId }],
  };
}

function resolveBauCuaRound(
  state: BauCuaState,
  lockCollector: BauCuaState['lockCollector'],
  lockEvent: BauCuaEvent,
): TransitionResult<BauCuaState, BauCuaEvent> {
  const { dice, nextState: rngState } = rollBauCuaDice(state.rngState);
  const lastRoundBets = state.ledger.bets;
  const settled = settleChipBets(state.ledger, (slot) => dice.filter((die) => die === slot).length);
  const revealEvent: BauCuaEvent = {
    type: 'BAU_CUA_ROUND_REVEALED',
    round: state.round,
    dice,
    payouts: settled.payouts,
    deltas: settled.deltas,
  };
  const allBroke = Object.values(settled.ledger.balances).every((balance) => balance <= 0);
  const shouldEnd = state.round >= state.config.maxRounds || allBroke;
  const winnerIds = shouldEnd ? computeBauCuaWinners(settled.ledger.balances) : [];
  const events: BauCuaEvent[] = shouldEnd
    ? [
        lockEvent,
        revealEvent,
        { type: 'BAU_CUA_GAME_WON', winnerIds, scores: settled.ledger.balances },
      ]
    : [lockEvent, revealEvent];

  return {
    ok: true,
    state: {
      ...state,
      rngState,
      phase: shouldEnd ? 'GAME_OVER' : 'REVEALED',
      ledger: settled.ledger,
      lockCollector,
      lastDice: dice,
      lastPayouts: settled.payouts,
      lastDeltas: settled.deltas,
      lastRoundBets,
      winnerIds,
    },
    events,
  };
}

function applyLockBet(
  state: BauCuaState,
  playerId: string,
): TransitionResult<BauCuaState, BauCuaEvent> {
  const error = validateBettingAction(state, playerId);
  if (error) return { ok: false, error };
  const nextCollector = submitSimultaneousAction(state.lockCollector, playerId, true);
  const lockEvent: BauCuaEvent = { type: 'BAU_CUA_PLAYER_LOCKED', playerId };
  if (!isSimultaneousComplete(nextCollector)) {
    return {
      ok: true,
      state: { ...state, lockCollector: nextCollector },
      events: [lockEvent],
    };
  }
  return resolveBauCuaRound(state, nextCollector, lockEvent);
}

function applyNextRound(
  state: BauCuaState,
  playerId: string,
): TransitionResult<BauCuaState, BauCuaEvent> {
  if (state.phase !== 'REVEALED') return { ok: false, error: 'Round is not ready to advance' };
  if (!isSeatedBauCuaPlayer(state, playerId)) return { ok: false, error: 'Unknown player' };
  const nextRound = state.round + 1;
  const activePlayerIds = state.players
    .map((player) => player.id)
    .filter((id) => (state.ledger.balances[id] ?? 0) > 0);
  return {
    ok: true,
    state: {
      ...state,
      phase: 'BETTING',
      round: nextRound,
      lockCollector: createSimultaneousCollector<true>(activePlayerIds),
      lastDice: null,
      lastPayouts: {},
      lastDeltas: {},
      lastRoundBets: {},
    },
    events: [{ type: 'BAU_CUA_ROUND_STARTED', round: nextRound }],
  };
}

/** Build the initial deterministic Bầu Cua state at round 1 BETTING with equal starting chips. */
export function createInitialBauCuaState(setup: MatchSetup<BauCuaGameConfig>): {
  state: BauCuaState;
  events: readonly BauCuaEvent[];
} {
  const config = BauCuaGameConfigSchema.parse(setup.config);
  const { players, playerIds } = mapMatchPlayers(setup.players);
  return {
    state: {
      rngState: normalizeSeed(setup.seed),
      players,
      phase: 'BETTING',
      round: 1,
      config,
      ledger: createChipLedger<BauCuaMascot>(playerIds, config.startingChips),
      lockCollector: createSimultaneousCollector<true>(playerIds),
      lastDice: null,
      lastPayouts: {},
      lastDeltas: {},
      lastRoundBets: {},
      winnerIds: [],
    },
    events: [{ type: 'BAU_CUA_ROUND_STARTED', round: 1 }],
  };
}

/** Apply a validated Bầu Cua command deterministically and return the next state and events. */
export function applyBauCuaCommand(
  state: BauCuaState,
  command: BauCuaCommand,
): TransitionResult<BauCuaState, BauCuaEvent> {
  switch (command.type) {
    case 'PLACE_BET':
      return applyPlaceBet(state, command.playerId, command.mascot, command.amount);
    case 'CLEAR_BETS':
      return applyClearBets(state, command.playerId);
    case 'LOCK_BET':
      return applyLockBet(state, command.playerId);
    case 'NEXT_ROUND':
      return applyNextRound(state, command.playerId);
  }
}

/** Return player IDs expected to act now (all unlocked bettors in BETTING, first player in REVEALED). */
export function getBauCuaActingPlayerIds(state: BauCuaState): readonly string[] {
  if (state.phase === 'BETTING') return getPendingPlayerIds(state.lockCollector);
  if (state.phase === 'REVEALED') return state.players[0] ? [state.players[0].id] : [];
  return [];
}

/** Return command types currently legal for playerId given phase, balance, bets, and lock status. */
export function getBauCuaLegalCommandTypes(
  state: BauCuaState,
  playerId: string,
): readonly BauCuaCommand['type'][] {
  if (state.phase === 'GAME_OVER' || !isSeatedBauCuaPlayer(state, playerId)) return [];
  if (state.phase === 'REVEALED') return ['NEXT_ROUND'];
  if (
    !state.lockCollector.expectedPlayerIds.includes(playerId) ||
    isBauCuaPlayerLocked(state, playerId)
  ) {
    return [];
  }
  const legal: BauCuaCommand['type'][] = [];
  if ((state.ledger.balances[playerId] ?? 0) > 0) legal.push('PLACE_BET');
  if (getPlayerBetTotal(state.ledger, playerId) > 0) legal.push('CLEAR_BETS');
  legal.push('LOCK_BET');
  return legal;
}

/** Project authoritative Bầu Cua state into a JSON-serializable viewer view without rngState. */
export function projectBauCuaStateForPlayer(
  state: BauCuaState,
  _viewerId: ViewerId,
): BauCuaPlayerView {
  const lockedPlayerIds = state.lockCollector.expectedPlayerIds.filter((id) =>
    Object.hasOwn(state.lockCollector.submissions, id),
  );
  return {
    players: state.players,
    phase: state.phase,
    round: state.round,
    maxRounds: state.config.maxRounds,
    config: state.config,
    balances: state.ledger.balances,
    bets: state.ledger.bets,
    lockedPlayerIds,
    pendingPlayerIds: getPendingPlayerIds(state.lockCollector),
    lastDice: state.lastDice,
    lastPayouts: state.lastPayouts,
    lastDeltas: state.lastDeltas,
    lastRoundBets: state.lastRoundBets,
    winnerIds: state.winnerIds,
    scores: state.ledger.balances,
  };
}
