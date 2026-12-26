import type { DomainEvent } from '../events';
import type { BoardConfig, GameState, PropertyOwnership } from '../types';
import {
  clearBlockedTilesForIndices,
  determineNetWorthWinner,
  findNextNonBankruptPlayerIndex,
  getActivePlayer,
  getNonBankruptPlayers,
  getPlayer,
  getPostActionPhase,
  getTile,
  setOwnership,
  updatePlayer,
} from './helpers';

type BankruptcyResult =
  { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string };

/** Pay off pendingDebt in full from debtor's cash during DEBT_RESOLUTION and resume the appropriate turn phase. */
export function applyDebtSettlement(state: GameState, playerId: string): BankruptcyResult {
  if (state.phase !== 'DEBT_RESOLUTION' || !state.pendingDebt) {
    return { ok: false, error: 'No pending debt' };
  }
  const debt = state.pendingDebt;
  if (debt.debtorId !== playerId) {
    return { ok: false, error: 'Not the debtor' };
  }
  const debtor = getPlayer(state, playerId);
  if (!debtor || debtor.cash < debt.amount) {
    return { ok: false, error: 'Not enough cash to settle debt' };
  }

  let nextPlayers = updatePlayer(state.players, debtor.id, (p) => ({
    ...p,
    cash: p.cash - debt.amount,
  }));

  if (debt.creditorId !== 'bank') {
    nextPlayers = updatePlayer(nextPlayers, debt.creditorId, (p) => ({
      ...p,
      cash: p.cash + debt.amount,
    }));
  }

  const active = getActivePlayer(state);
  const nextPhase = active.id === debtor.id ? getPostActionPhase(state) : 'POST_ROLL';

  const addToPool =
    state.houseRules.freeParkingJackpot &&
    debt.creditorId === 'bank' &&
    debt.reason !== '3rd turn Jail fine'
      ? debt.amount
      : 0;

  return {
    ok: true,
    state: {
      ...state,
      players: nextPlayers,
      pendingDebt: null,
      phase: nextPhase,
      freeParkingPool: state.freeParkingPool + addToPool,
    },
    events: [
      {
        type: 'DEBT_SETTLED',
        debtorId: debtor.id,
        creditorId: debt.creditorId,
        amount: debt.amount,
      },
    ],
  };
}

function liquidateDebtorBuildings(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): {
  properties: Record<string, PropertyOwnership>;
  bankHouses: number;
  bankHotels: number;
  liquidationCash: number;
} {
  let bankHouses = state.bankHouses;
  let bankHotels = state.bankHotels;
  let liquidationCash = 0;
  let nextProps = { ...state.properties };

  for (const [key, own] of Object.entries(state.properties)) {
    if (own.ownerId !== playerId || own.houses <= 0) continue;
    const tileIdx = Number(key);
    const tile = getTile(board, tileIdx);
    if (tile.kind !== 'street') continue;

    if (own.houses === 5) {
      bankHotels += 1;
    } else {
      bankHouses += own.houses;
    }
    liquidationCash += own.houses * Math.floor(tile.houseCost / 2);
    nextProps = setOwnership(nextProps, tileIdx, { ...own, houses: 0 });
  }

  return { properties: nextProps, bankHouses, bankHotels, liquidationCash };
}

function transferOrReleaseDebtorProperties(
  properties: Record<string, PropertyOwnership>,
  playerId: string,
  creditorId: string,
): Record<string, PropertyOwnership> {
  let nextProps = { ...properties };
  for (const [key, own] of Object.entries(properties)) {
    if (own.ownerId !== playerId) continue;
    const tileIdx = Number(key);
    const replacement =
      creditorId === 'bank' ? null : { ownerId: creditorId, houses: 0, mortgaged: own.mortgaged };
    nextProps = setOwnership(nextProps, tileIdx, replacement);
  }
  return nextProps;
}

function buildMaxTurnsGameOver(
  interimState: GameState,
  nextTurn: number,
  events: DomainEvent[],
): BankruptcyResult {
  const endedState: GameState = {
    ...interimState,
    turnNumber: nextTurn,
    doublesCount: 0,
    tradeProposedThisTurn: false,
    phase: 'GAME_OVER',
  };
  const winnerId = determineNetWorthWinner(endedState);
  if (winnerId) events.push({ type: 'GAME_WON', winnerId });
  return { ok: true, state: { ...endedState, winnerId }, events };
}

function finalizePostBankruptcyTurn(
  interimState: GameState,
  events: DomainEvent[],
  preservePhaseIfActiveAlive = false,
): BankruptcyResult {
  const remaining = getNonBankruptPlayers(interimState);
  if (remaining.length <= 1) {
    const winnerId = remaining[0]?.id ?? null;
    if (winnerId) events.push({ type: 'GAME_WON', winnerId });
    return { ok: true, state: { ...interimState, phase: 'GAME_OVER', winnerId }, events };
  }

  const active = getActivePlayer(interimState);
  if (!active.bankrupt) {
    return {
      ok: true,
      state: preservePhaseIfActiveAlive
        ? interimState
        : { ...interimState, phase: 'POST_ROLL', doublesCount: 0 },
      events,
    };
  }

  const nextTurn = interimState.turnNumber + 1;
  if (interimState.houseRules.maxTurns !== null && nextTurn > interimState.houseRules.maxTurns) {
    return buildMaxTurnsGameOver(interimState, nextTurn, events);
  }

  const nextActiveIdx = findNextNonBankruptPlayerIndex(
    interimState,
    interimState.activePlayerIndex,
  );
  return {
    ok: true,
    state: {
      ...interimState,
      activePlayerIndex: nextActiveIdx,
      phase: 'PRE_ROLL',
      doublesCount: 0,
      turnNumber: nextTurn,
      tradeProposedThisTurn: false,
    },
    events,
  };
}

function eliminatePlayerAndTransfer(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  creditorId: string,
  preservePhaseIfActiveAlive: boolean,
): BankruptcyResult {
  const debtor = getPlayer(state, playerId)!;
  const liquidated = liquidateDebtorBuildings(state, board, playerId);
  const cashPool = Math.max(0, debtor.cash) + liquidated.liquidationCash;
  const nextProps = transferOrReleaseDebtorProperties(liquidated.properties, playerId, creditorId);

  let nextPlayers = updatePlayer(state.players, playerId, (p) => ({
    ...p,
    cash: 0,
    jailFreeCards: 0,
    bankrupt: true,
  }));

  if (creditorId !== 'bank') {
    nextPlayers = updatePlayer(nextPlayers, creditorId, (p) => ({
      ...p,
      cash: p.cash + cashPool,
      jailFreeCards: p.jailFreeCards + debtor.jailFreeCards,
    }));
  }

  const events: DomainEvent[] = [{ type: 'PLAYER_BANKRUPT', playerId, creditorId }];
  const clearPendingTrade =
    state.pendingTrade &&
    (state.pendingTrade.fromPlayerId === playerId || state.pendingTrade.toPlayerId === playerId);

  const interimState: GameState = {
    ...state,
    players: nextPlayers,
    properties: nextProps,
    tradeBlockedTiles: clearBlockedTilesForIndices(
      state.tradeBlockedTiles,
      Object.entries(state.properties)
        .filter(([, own]) => own.ownerId === playerId)
        .map(([idx]) => Number(idx)),
    ),
    bankHouses: liquidated.bankHouses,
    bankHotels: liquidated.bankHotels,
    pendingDebt: state.pendingDebt?.debtorId === playerId ? null : state.pendingDebt,
    pendingTrade: clearPendingTrade ? null : state.pendingTrade,
  };

  return finalizePostBankruptcyTurn(interimState, events, preservePhaseIfActiveAlive);
}

/** Eliminate the debtor during DEBT_RESOLUTION, liquidating buildings and transferring remaining assets to the creditor or bank. */
export function applyBankruptcy(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): BankruptcyResult {
  if (state.phase !== 'DEBT_RESOLUTION' || !state.pendingDebt) {
    return { ok: false, error: 'Can only declare bankruptcy during debt resolution' };
  }
  const debt = state.pendingDebt;
  if (debt.debtorId !== playerId) {
    return { ok: false, error: 'Not the debtor' };
  }
  return eliminatePlayerAndTransfer(state, board, playerId, debt.creditorId, false);
}

/** Voluntarily concede the match, releasing properties to bank or settling active debt to creditor. */
export function applyConcede(
  state: GameState,
  board: BoardConfig,
  playerId: string,
): BankruptcyResult {
  if (state.phase === 'GAME_OVER') {
    return { ok: false, error: 'Game is already over' };
  }
  if (state.phase === 'AUCTION') {
    return { ok: false, error: 'Finish auction before conceding' };
  }
  const player = getPlayer(state, playerId);
  if (!player || player.bankrupt) {
    return { ok: false, error: 'Player is not active' };
  }
  if (state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === playerId) {
    return applyBankruptcy(state, board, playerId);
  }
  return eliminatePlayerAndTransfer(state, board, playerId, 'bank', true);
}
