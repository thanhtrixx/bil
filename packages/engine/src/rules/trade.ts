import type { GameCommand } from '../commands';
import type { DomainEvent } from '../events';
import type {
  BoardConfig,
  ColorGroup,
  GameState,
  TradeOffer,
  TradeRejectionRecord,
  TradeRejectReason,
} from '../types';
import {
  clearBlockedTilesForIndices,
  getNewlyCompletedMonopolies,
  getOwnership,
  getPlayer,
  getTile,
  groupHasAnyHouses,
  isBuyableTile,
  setOwnership,
  updatePlayer,
} from './helpers';

/** Quantitative breakdown of a TradeOffer used by UI fairness meters and AI bot evaluators. */
export interface TradeFairnessEvaluation {
  offerValue: number;
  requestValue: number;
  delta: number; // offerValue - requestValue
  proposerCompletesMonopolies: ColorGroup[];
  recipientCompletesMonopolies: ColorGroup[];
}

function getFairnessTileValue(state: GameState, board: BoardConfig, tileIndex: number): number {
  const tile = getTile(board, tileIndex);
  if (!isBuyableTile(tile)) return 0;
  return getOwnership(state, tileIndex)?.mortgaged ? Math.floor(tile.price * 0.55) : tile.price;
}

function getCompletedGroups(
  prevState: GameState,
  nextState: GameState,
  board: BoardConfig,
  playerId: string,
  acquiredTileIndices: readonly number[],
): ColorGroup[] {
  return getNewlyCompletedMonopolies(prevState, nextState, board, playerId, acquiredTileIndices)
    .filter(
      (e): e is Extract<DomainEvent, { type: 'MONOPOLY_COMPLETED' }> =>
        e.type === 'MONOPOLY_COMPLETED',
    )
    .map((e) => e.group);
}

/**
 * Evaluates the material value and monopoly-completion impact of a trade offer without mutating state.
 */
export function evaluateTradeFairness(
  state: GameState,
  board: BoardConfig,
  offer: TradeOffer,
): TradeFairnessEvaluation {
  let offerValue = offer.offerCash + offer.offerJailCards * 50;
  for (const idx of offer.offerTileIndices) {
    offerValue += getFairnessTileValue(state, board, idx);
  }

  let requestValue = offer.requestCash + offer.requestJailCards * 50;
  for (const idx of offer.requestTileIndices) {
    requestValue += getFairnessTileValue(state, board, idx);
  }

  let nextProps = { ...state.properties };
  for (const idx of offer.offerTileIndices) {
    const own = getOwnership(state, idx) ?? {
      ownerId: offer.fromPlayerId,
      houses: 0,
      mortgaged: false,
    };
    nextProps = setOwnership(nextProps, idx, { ...own, ownerId: offer.toPlayerId });
  }
  for (const idx of offer.requestTileIndices) {
    const own = getOwnership(state, idx) ?? {
      ownerId: offer.toPlayerId,
      houses: 0,
      mortgaged: false,
    };
    nextProps = setOwnership(nextProps, idx, { ...own, ownerId: offer.fromPlayerId });
  }

  const simulatedState: GameState = {
    ...state,
    properties: nextProps,
  };

  return {
    offerValue,
    requestValue,
    delta: offerValue - requestValue,
    proposerCompletesMonopolies: getCompletedGroups(
      state,
      simulatedState,
      board,
      offer.fromPlayerId,
      offer.requestTileIndices,
    ),
    recipientCompletesMonopolies: getCompletedGroups(
      state,
      simulatedState,
      board,
      offer.toPlayerId,
      offer.offerTileIndices,
    ),
  };
}

type TradeValidationResult = { ok: true } | { ok: false; error: string };

function validateTradeTiles(
  state: GameState,
  board: BoardConfig,
  tileIndices: readonly number[],
  expectedOwnerId: string,
  roleLabel: 'Proposer' | 'Recipient',
): TradeValidationResult {
  for (const tileIdx of tileIndices) {
    const own = getOwnership(state, tileIdx);
    if (!own || own.ownerId !== expectedOwnerId) {
      return { ok: false, error: `${roleLabel} does not own tile ${tileIdx}` };
    }
    const tile = getTile(board, tileIdx);
    if (tile.kind === 'street' && groupHasAnyHouses(state, board, tile.group)) {
      return { ok: false, error: 'Cannot trade property in a group with houses' };
    }
  }
  return { ok: true };
}

function validateTradeParticipantsAndResources(
  state: GameState,
  offer: TradeOffer,
): TradeValidationResult {
  const from = getPlayer(state, offer.fromPlayerId);
  const to = getPlayer(state, offer.toPlayerId);
  if (!from || !to || from.bankrupt || to.bankrupt) {
    return { ok: false, error: 'Invalid trade participants' };
  }
  if (offer.offerCash > from.cash || offer.requestCash > to.cash) {
    return { ok: false, error: 'Insufficient cash for trade' };
  }
  if (offer.offerJailCards > from.jailFreeCards || offer.requestJailCards > to.jailFreeCards) {
    return { ok: false, error: 'Insufficient jail cards for trade' };
  }
  return { ok: true };
}

function hasTradeValue(offer: TradeOffer): boolean {
  return (
    offer.offerCash > 0 ||
    offer.requestCash > 0 ||
    offer.offerTileIndices.length > 0 ||
    offer.requestTileIndices.length > 0 ||
    offer.offerJailCards > 0 ||
    offer.requestJailCards > 0
  );
}

function isValidDebtRescueSale(state: GameState, offer: TradeOffer): boolean {
  if (state.phase !== 'DEBT_RESOLUTION' || !state.pendingDebt) return false;
  return (
    state.pendingDebt.debtorId === offer.fromPlayerId &&
    offer.offerCash === 0 &&
    offer.requestCash > 0 &&
    offer.offerTileIndices.length > 0 &&
    offer.requestTileIndices.length === 0
  );
}

/** Validate that both sides of a TradeOffer own the offered assets, have sufficient cash, and no houses block street trades. */
export function validateTradeOffer(
  state: GameState,
  board: BoardConfig,
  offer: TradeOffer,
): TradeValidationResult {
  const isNormalTradePhase = state.phase === 'PRE_ROLL' || state.phase === 'POST_ROLL';
  if (!isNormalTradePhase && !isValidDebtRescueSale(state, offer)) {
    return { ok: false, error: 'Cannot trade during this phase' };
  }
  if (state.pendingTrade !== null) {
    return { ok: false, error: 'Another trade is already pending' };
  }
  if (offer.fromPlayerId === offer.toPlayerId) {
    return { ok: false, error: 'Cannot trade with yourself' };
  }

  const participantCheck = validateTradeParticipantsAndResources(state, offer);
  if (!participantCheck.ok) return participantCheck;

  const offerTilesCheck = validateTradeTiles(
    state,
    board,
    offer.offerTileIndices,
    offer.fromPlayerId,
    'Proposer',
  );
  if (!offerTilesCheck.ok) return offerTilesCheck;

  const requestTilesCheck = validateTradeTiles(
    state,
    board,
    offer.requestTileIndices,
    offer.toPlayerId,
    'Recipient',
  );
  if (!requestTilesCheck.ok) return requestTilesCheck;

  if (!hasTradeValue(offer)) {
    return { ok: false, error: 'Empty trade offer' };
  }

  return { ok: true };
}

/** Validate and store a pending TradeOffer on GameState, recording bot offer turn cooldowns if applicable. */
export function applyProposeTrade(
  state: GameState,
  board: BoardConfig,
  offer: TradeOffer,
): { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string } {
  const valid = validateTradeOffer(state, board, offer);
  if (!valid.ok) return valid;

  const fromPlayer = getPlayer(state, offer.fromPlayerId);
  const lastBotTradeOfferTurn = fromPlayer?.isBot
    ? { ...state.lastBotTradeOfferTurn, [offer.toPlayerId]: state.turnNumber }
    : state.lastBotTradeOfferTurn;

  return {
    ok: true,
    state: {
      ...state,
      pendingTrade: offer,
      tradeProposedThisTurn: true,
      lastBotTradeOfferTurn,
    },
    events: [
      { type: 'TRADE_PROPOSED', fromPlayerId: offer.fromPlayerId, toPlayerId: offer.toPlayerId },
    ],
  };
}

type TradeActionResult =
  { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string };

function requirePendingTradeFor(
  state: GameState,
  playerId: string,
  role: 'recipient' | 'proposer',
): { ok: true; trade: TradeOffer } | { ok: false; error: string } {
  const trade = state.pendingTrade;
  if (!trade) return { ok: false, error: 'No pending trade' };
  const expectedId = role === 'recipient' ? trade.toPlayerId : trade.fromPlayerId;
  if (expectedId !== playerId) {
    return {
      ok: false,
      error: role === 'recipient' ? 'Not trade recipient' : 'Not trade proposer',
    };
  }
  return { ok: true, trade };
}

/** Execute the pending TradeOffer for the recipient, transferring assets and checking new monopolies. */
export function applyAcceptTrade(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): TradeActionResult {
  const pending = requirePendingTradeFor(state, playerId, 'recipient');
  if (!pending.ok) return pending;
  const trade = pending.trade;

  // Re-validate in case state changed
  const check = validateTradeOffer({ ...state, pendingTrade: null }, board, trade);
  if (!check.ok) return check;

  let nextProps = { ...state.properties };
  for (const idx of trade.offerTileIndices) {
    const own = getOwnership(state, idx)!;
    nextProps = setOwnership(nextProps, idx, { ...own, ownerId: trade.toPlayerId });
  }
  for (const idx of trade.requestTileIndices) {
    const own = getOwnership(state, idx)!;
    nextProps = setOwnership(nextProps, idx, { ...own, ownerId: trade.fromPlayerId });
  }

  let nextPlayers = updatePlayer(state.players, trade.fromPlayerId, (p) => ({
    ...p,
    cash: p.cash - trade.offerCash + trade.requestCash,
    jailFreeCards: p.jailFreeCards - trade.offerJailCards + trade.requestJailCards,
  }));
  nextPlayers = updatePlayer(nextPlayers, trade.toPlayerId, (p) => ({
    ...p,
    cash: p.cash + trade.offerCash - trade.requestCash,
    jailFreeCards: p.jailFreeCards + trade.offerJailCards - trade.requestJailCards,
  }));

  const nextBlocked = clearBlockedTilesForIndices(state.tradeBlockedTiles, [
    ...trade.offerTileIndices,
    ...trade.requestTileIndices,
  ]);

  const nextState: GameState = {
    ...state,
    players: nextPlayers,
    properties: nextProps,
    tradeBlockedTiles: nextBlocked,
    pendingTrade: null,
  };

  const events: DomainEvent[] = [
    {
      type: 'TRADE_ACCEPTED',
      fromPlayerId: trade.fromPlayerId,
      toPlayerId: trade.toPlayerId,
      offer: trade,
    },
    ...getNewlyCompletedMonopolies(
      state,
      nextState,
      board,
      trade.toPlayerId,
      trade.offerTileIndices,
    ),
    ...getNewlyCompletedMonopolies(
      state,
      nextState,
      board,
      trade.fromPlayerId,
      trade.requestTileIndices,
    ),
  ];

  return {
    ok: true,
    state: nextState,
    events,
  };
}

/** Optional rejection reason, tile-lock, and proposer-mute settings for applyRejectTrade. */
export interface RejectTradeOptions {
  reason?: TradeRejectReason;
  lockRequestedTiles?: boolean;
  muteProposerTurns?: number | 'match';
}

function getCooldownTurns(rejections: number): number {
  if (rejections <= 1) return 4;
  if (rejections === 2) return 8;
  return 999999;
}

function recordTileRejections(
  history: Record<string, TradeRejectionRecord> | undefined,
  trade: TradeOffer,
  turnNumber: number,
  offerValue: number,
): Record<string, TradeRejectionRecord> | undefined {
  if (trade.requestTileIndices.length === 0) return history;
  const next: Record<string, TradeRejectionRecord> = { ...history };
  for (const tileIdx of trade.requestTileIndices) {
    const key = `${trade.fromPlayerId}->${trade.toPlayerId}:${tileIdx}`;
    const prev = next[key];
    const rejections = (prev?.rejections ?? 0) + 1;
    next[key] = {
      rejections,
      lastTurn: turnNumber,
      lastOfferValue: Math.max(prev?.lastOfferValue ?? 0, offerValue),
      cooldownUntilTurn: turnNumber + getCooldownTurns(rejections),
    };
  }
  return next;
}

function appendBlockedTiles(
  blocked: Record<string, number[]> | undefined,
  playerId: string,
  tileIndices: readonly number[],
): Record<string, number[]> | undefined {
  if (tileIndices.length === 0) return blocked;
  const existing = blocked?.[playerId] ?? [];
  const merged = Array.from(new Set([...existing, ...tileIndices]));
  return { ...blocked, [playerId]: merged };
}

function applyMuteProposer(
  muted: Record<string, Record<string, number>> | undefined,
  playerId: string,
  proposerId: string,
  untilTurn: number | null,
): Record<string, Record<string, number>> | undefined {
  const playerMap = { ...muted?.[playerId] };
  if (untilTurn === null) {
    delete playerMap[proposerId];
  } else {
    playerMap[proposerId] = untilTurn;
  }
  return { ...muted, [playerId]: playerMap };
}

function resolveRejectReason(opts: RejectTradeOptions): TradeRejectReason {
  if (opts.lockRequestedTiles) return 'not_for_sale';
  if (opts.muteProposerTurns) return 'muted_proposer';
  return opts.reason ?? 'manual';
}

/** Decline the pending TradeOffer as recipient, recording cooldown backoff and optional tile locks or proposer mutes. */
export function applyRejectTrade(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  opts: RejectTradeOptions = {},
): TradeActionResult {
  const pending = requirePendingTradeFor(state, playerId, 'recipient');
  if (!pending.ok) return pending;
  const trade = pending.trade;

  const offerValue = evaluateTradeFairness(state, board, trade).offerValue;
  const tradeRejectionHistory = recordTileRejections(
    state.tradeRejectionHistory,
    trade,
    state.turnNumber,
    offerValue,
  );
  const tradeBlockedTiles = opts.lockRequestedTiles
    ? appendBlockedTiles(state.tradeBlockedTiles, playerId, trade.requestTileIndices)
    : state.tradeBlockedTiles;

  const muteUntil = opts.muteProposerTurns
    ? opts.muteProposerTurns === 'match'
      ? 999999
      : state.turnNumber + opts.muteProposerTurns
    : undefined;
  const mutedTradeProposers =
    muteUntil !== undefined
      ? applyMuteProposer(state.mutedTradeProposers, playerId, trade.fromPlayerId, muteUntil)
      : state.mutedTradeProposers;

  const reason = resolveRejectReason(opts);

  return {
    ok: true,
    state: {
      ...state,
      pendingTrade: null,
      tradeRejectionHistory,
      tradeBlockedTiles,
      mutedTradeProposers,
    },
    events: [
      {
        type: 'TRADE_REJECTED',
        fromPlayerId: trade.fromPlayerId,
        toPlayerId: trade.toPlayerId,
        offer: trade,
        reason,
      },
    ],
  };
}

function toggleTileBlocked(
  blocked: Record<string, number[]> | undefined,
  playerId: string,
  tileIndex: number,
): Record<string, number[]> | undefined {
  const current = blocked?.[playerId] ?? [];
  const nextList = current.includes(tileIndex)
    ? current.filter((x) => x !== tileIndex)
    : [...current, tileIndex];
  return { ...blocked, [playerId]: nextList };
}

/** Toggle not-for-sale tile locks, proposer mutes, or bot trade auto-decline preferences for a player. */
export function applyUpdateTradePreferences(
  state: GameState,
  cmd: Extract<GameCommand, { type: 'UPDATE_TRADE_PREFERENCES' }>,
): TradeActionResult {
  const player = getPlayer(state, cmd.playerId);
  if (!player || player.bankrupt) {
    return { ok: false, error: 'Invalid player' };
  }

  let tradeBlockedTiles = state.tradeBlockedTiles;
  if (cmd.toggleNotForSaleTile !== undefined) {
    const own = getOwnership(state, cmd.toggleNotForSaleTile);
    if (!own || own.ownerId !== cmd.playerId) {
      return { ok: false, error: 'Player does not own this property' };
    }
    tradeBlockedTiles = toggleTileBlocked(
      tradeBlockedTiles,
      cmd.playerId,
      cmd.toggleNotForSaleTile,
    );
  }

  const mutedTradeProposers =
    cmd.muteProposerId !== undefined && cmd.muteUntilTurn !== undefined
      ? applyMuteProposer(
          state.mutedTradeProposers,
          cmd.playerId,
          cmd.muteProposerId,
          cmd.muteUntilTurn,
        )
      : state.mutedTradeProposers;

  const autoDeclineBotTrades =
    cmd.autoDeclineBotTrades !== undefined
      ? { ...state.autoDeclineBotTrades, [cmd.playerId]: cmd.autoDeclineBotTrades }
      : state.autoDeclineBotTrades;

  return {
    ok: true,
    state: {
      ...state,
      tradeBlockedTiles,
      mutedTradeProposers,
      autoDeclineBotTrades,
    },
    events: [],
  };
}

/** Withdraw the pending TradeOffer as its original proposer. */
export function applyCancelTrade(state: GameState, playerId: string): TradeActionResult {
  const pending = requirePendingTradeFor(state, playerId, 'proposer');
  if (!pending.ok) return pending;
  const trade = pending.trade;

  return {
    ok: true,
    state: { ...state, pendingTrade: null },
    events: [
      { type: 'TRADE_CANCELLED', fromPlayerId: trade.fromPlayerId, toPlayerId: trade.toPlayerId },
    ],
  };
}
