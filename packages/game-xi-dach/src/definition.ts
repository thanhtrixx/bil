import {
  type GameDefinition,
  type GameOverResult,
  getPendingPlayerIds,
  getPlayerBetTotal,
  projectHandsForViewer,
  type StandardCard,
  type ViewerId,
} from '@bil/game-core';
import { chooseXiDachBotCommand, chooseXiDachTimeoutCommand } from './bot';
import { applyXiDachCommand, createInitialXiDachState } from './rules';
import {
  canDealerReveal,
  canPlayerStand,
  evaluateXiDachHand,
  XI_DACH_MAX_HAND_SIZE,
} from './scoring';
import {
  XI_DACH_MAX_PLAYERS,
  XI_DACH_MIN_PLAYERS,
  type XiDachCommand,
  XiDachCommandSchema,
  type XiDachEvent,
  type XiDachGameConfig,
  XiDachGameConfigSchema,
  type XiDachHandEvaluation,
  type XiDachPlayerView,
  type XiDachState,
} from './types';

function getActiveTurnId(state: XiDachState): string | null {
  return state.phase === 'PLAYER_TURNS' ? (state.activeTurnIds[state.turnCursor] ?? null) : null;
}

/** Return the list of player IDs currently expected to act in the active phase. */
export function getXiDachActingPlayerIds(state: XiDachState): readonly string[] {
  if (state.phase === 'BETTING') return getPendingPlayerIds(state.lockCollector);
  if (state.phase === 'PLAYER_TURNS') {
    const activeId = getActiveTurnId(state);
    return activeId ? [activeId] : [];
  }
  if (state.phase === 'DEALER_TURN') return [state.dealerId];
  return state.phase === 'REVEALED' ? state.players.map((p) => p.id) : [];
}

function getBettingLegalTypes(state: XiDachState, playerId: string): string[] {
  if (!getPendingPlayerIds(state.lockCollector).includes(playerId)) return [];
  const balance = Object.hasOwn(state.ledger.balances, playerId)
    ? (state.ledger.balances[playerId] ?? 0)
    : 0;
  const hasBet = getPlayerBetTotal(state.ledger, playerId) > 0;
  return [...(balance > 0 ? ['PLACE_BET'] : []), ...(hasBet ? ['CLEAR_BETS'] : []), 'LOCK_BET'];
}

function getHandActionTypes(
  hand: readonly StandardCard[],
  finishType: 'STAND' | 'REVEAL_ALL',
  canFinish: (ev: XiDachHandEvaluation) => boolean,
): string[] {
  const ev = evaluateXiDachHand(hand);
  const canHit = ev.cardCount < XI_DACH_MAX_HAND_SIZE && !ev.isSpecial && ev.rank !== 'bust';
  return [...(canHit ? ['HIT'] : []), ...(canFinish(ev) ? [finishType] : [])];
}

/** Return the legal command type names available to playerId in the current state. */
export function getXiDachLegalCommandTypes(
  state: XiDachState,
  playerId: string,
): readonly string[] {
  if (state.phase === 'BETTING') return getBettingLegalTypes(state, playerId);
  if (state.phase === 'PLAYER_TURNS' && getActiveTurnId(state) === playerId) {
    return getHandActionTypes(state.hands[playerId] ?? [], 'STAND', canPlayerStand);
  }
  if (state.phase === 'DEALER_TURN' && playerId === state.dealerId) {
    return getHandActionTypes(state.hands[playerId] ?? [], 'REVEAL_ALL', canDealerReveal);
  }
  if (state.phase === 'REVEALED' && state.players.some((p) => p.id === playerId)) {
    return ['NEXT_ROUND'];
  }
  return [];
}

function buildRevealedProjection(hands: Readonly<Record<string, readonly StandardCard[]>>): {
  revealedHands: Record<string, readonly StandardCard[]>;
  revealedEvals: Record<string, XiDachHandEvaluation>;
} {
  const revealedHands: Record<string, readonly StandardCard[]> = {};
  const revealedEvals: Record<string, XiDachHandEvaluation> = {};
  for (const [id, cards] of Object.entries(hands)) {
    revealedHands[id] = [...cards];
    revealedEvals[id] = evaluateXiDachHand(cards);
  }
  return { revealedHands, revealedEvals };
}

/** Project authoritative Xì Dách Tết state into a viewer-safe payload without deck or hidden cards. */
export function projectXiDachStateForPlayer(
  state: XiDachState,
  viewerId: ViewerId,
): XiDachPlayerView {
  const projected = projectHandsForViewer(state.hands, viewerId);
  const revealed =
    state.phase === 'REVEALED' || state.phase === 'GAME_OVER'
      ? buildRevealedProjection(state.hands)
      : { revealedHands: null, revealedEvals: null };
  const bets: Record<string, number> = {};
  for (const player of state.players) bets[player.id] = getPlayerBetTotal(state.ledger, player.id);

  return {
    phase: state.phase,
    round: state.round,
    maxRounds: state.config.maxRounds,
    players: state.players,
    dealerId: state.dealerId,
    balances: { ...state.ledger.balances },
    bets,
    pendingBetIds: getPendingPlayerIds(state.lockCollector),
    activePlayerId: state.phase === 'DEALER_TURN' ? state.dealerId : getActiveTurnId(state),
    stoodIds: [...state.stoodIds],
    myHand: projected.myHand,
    myHandEval: projected.myHand.length > 0 ? evaluateXiDachHand(projected.myHand) : null,
    handCounts: projected.handCounts,
    revealedHands: revealed.revealedHands,
    revealedEvals: revealed.revealedEvals,
    lastSettlements: state.lastSettlements,
    winnerIds: state.winnerIds,
  };
}

function getXiDachGameOver(state: XiDachState): GameOverResult | null {
  if (state.phase !== 'GAME_OVER') return null;
  const reason = state.round >= state.config.maxRounds ? 'MAX_ROUNDS_REACHED' : 'ALL_PLAYERS_BROKE';
  return { winnerIds: state.winnerIds, reason, scores: state.ledger.balances };
}

function projectXiDachEventsForPlayer(
  events: readonly XiDachEvent[],
  viewerId: ViewerId,
): readonly XiDachEvent[] {
  return events.map((event) => {
    if (event.type !== 'PLAYER_HIT' || viewerId === event.playerId) return event;
    return {
      type: 'PLAYER_HIT',
      playerId: event.playerId,
      cardCount: event.cardCount,
      busted: false,
    };
  });
}

/** Platform GameDefinition plugin exposing Xì Dách Tết to generic room hosts and registries. */
export const xiDachGameDefinition: GameDefinition<
  XiDachState,
  XiDachPlayerView,
  XiDachCommand,
  XiDachEvent,
  XiDachGameConfig
> = {
  id: 'xi-dach',
  version: 1,
  genre: 'card',
  capabilities: {
    minPlayers: XI_DACH_MIN_PLAYERS,
    maxPlayers: XI_DACH_MAX_PLAYERS,
    turnMode: 'sequential',
    hasHiddenInfo: true,
    supportsBots: true,
    supportsSpectators: true,
  },
  configSchema: XiDachGameConfigSchema,
  commandSchema: XiDachCommandSchema,
  defaultConfig: XiDachGameConfigSchema.parse({}),
  createInitialState: createInitialXiDachState,
  applyCommand(state, command) {
    return applyXiDachCommand(state, command);
  },
  getActingPlayerIds: getXiDachActingPlayerIds,
  getLegalCommandTypes: getXiDachLegalCommandTypes,
  isGameOver: getXiDachGameOver,
  projectStateForPlayer: projectXiDachStateForPlayer,
  projectEventsForPlayer: projectXiDachEventsForPlayer,
  chooseBotCommand: chooseXiDachBotCommand,
  chooseTimeoutCommand: chooseXiDachTimeoutCommand,
  getTimerPolicy(state) {
    if (state.phase === 'BETTING') return { durationSeconds: 25, allowExtend: false };
    if (state.phase === 'PLAYER_TURNS' || state.phase === 'DEALER_TURN') {
      return { durationSeconds: 20, allowExtend: false };
    }
    if (state.phase === 'REVEALED') {
      return { durationSeconds: 10, allowExtend: false, autoAdvance: true };
    }
    return null;
  },
};
