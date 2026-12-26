import type { GameCommand } from '../../commands';
import type { DomainEvent } from '../../events';
import { rollDie, shuffleArray } from '../../rng';
import { applyPassAuction, applyPlaceBid, startAuction } from '../../rules/auction';
import { applyBankruptcy, applyConcede, applyDebtSettlement } from '../../rules/bankruptcy';
import {
  applyBuildHouse,
  applyMortgage,
  applySellHouse,
  applyUnmortgage,
  canBuildHouse,
  canMortgage,
  canSellHouse,
  canUnmortgage,
  type ValidationResult,
} from '../../rules/building';
import {
  clearBlockedTilesForIndices,
  determineNetWorthWinner,
  findNextNonBankruptPlayerIndex,
  getNewlyCompletedMonopolies,
  getOwnership,
  getPostActionPhase,
  getTile,
  hasMonopoly,
  isBuyableTile,
  recordPropertyBought,
  setOwnership,
  updatePlayer,
} from '../../rules/helpers';
import { movePlayerBySteps, sendPlayerToJail } from '../../rules/movement';
import {
  applyAcceptTrade,
  applyCancelTrade,
  applyProposeTrade,
  applyRejectTrade,
  applyUpdateTradePreferences,
} from '../../rules/trade';
import type {
  BoardConfig,
  BuyableTileConfig,
  GameState,
  PlayerState,
  StreetTileConfig,
} from '../../types';

/** Discriminated result returned by applyCommand and command handlers, containing next state and events on success. */
export type ApplyCommandResult =
  { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string };

function pickNonMonopolyStreet(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  remaining: StreetTileConfig[],
): StreetTileConfig | undefined {
  const pickIdx = remaining.findIndex((tile) => {
    const candidateProps = setOwnership(state.properties, tile.index, {
      ownerId: playerId,
      houses: 0,
      mortgaged: false,
    });
    return !hasMonopoly({ ...state, properties: candidateProps }, board, playerId, tile.group);
  });
  if (pickIdx === -1) return undefined;
  return remaining.splice(pickIdx, 1)[0];
}

export function assignFastModeStreets(initialState: GameState, board: BoardConfig): GameState {
  const streetTiles = board.tiles.filter((t): t is StreetTileConfig => t.kind === 'street');
  const shuffledStreets = shuffleArray(streetTiles, initialState.rngState);
  let state: GameState = { ...initialState, rngState: shuffledStreets.nextState };
  const remaining = [...shuffledStreets.items];

  for (let round = 0; round < 2; round++) {
    for (const player of state.players) {
      const picked = pickNonMonopolyStreet(state, board, player.id, remaining);
      if (!picked) continue;
      state = {
        ...state,
        properties: setOwnership(state.properties, picked.index, {
          ownerId: player.id,
          houses: 0,
          mortgaged: false,
        }),
      };
    }
  }

  return state;
}

export function handlePendingTradeCommand(
  state: GameState,
  board: BoardConfig,
  cmd: GameCommand,
): ApplyCommandResult {
  if (cmd.type === 'ACCEPT_TRADE') return applyAcceptTrade(state, board, cmd.playerId);
  if (cmd.type === 'REJECT_TRADE') {
    return applyRejectTrade(state, board, cmd.playerId, {
      reason: cmd.reason,
      lockRequestedTiles: cmd.lockRequestedTiles,
      muteProposerTurns: cmd.muteProposerTurns,
    });
  }
  if (cmd.type === 'CANCEL_TRADE') return applyCancelTrade(state, cmd.playerId);
  if (cmd.type === 'UPDATE_TRADE_PREFERENCES') return applyUpdateTradePreferences(state, cmd);
  return { ok: false, error: 'Resolve pending trade first' };
}

export function handleNonActiveCommand(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
  cmd: GameCommand,
): ApplyCommandResult | null {
  switch (cmd.type) {
    case 'PLACE_BID':
      return applyPlaceBid(state, cmd.playerId, cmd.amount);
    case 'PASS_AUCTION':
      return applyPassAuction(state, cmd.playerId);
    case 'SETTLE_DEBT':
      return applyDebtSettlement(state, cmd.playerId);
    case 'DECLARE_BANKRUPTCY':
      return applyBankruptcy(state, board, cmd.playerId);
    case 'CONCEDE':
      return applyConcede(state, board, cmd.playerId);
    case 'UPDATE_TRADE_PREFERENCES':
      return applyUpdateTradePreferences(state, cmd);
    case 'PROPOSE_TRADE': {
      const isDebtorSelling =
        state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === cmd.playerId;
      if (cmd.playerId !== active.id && !isDebtorSelling) {
        return { ok: false, error: 'Only active player can propose trade' };
      }
      return applyProposeTrade(state, board, cmd.offer);
    }
    case 'ACCEPT_TRADE':
    case 'REJECT_TRADE':
    case 'CANCEL_TRADE':
      return { ok: false, error: 'No pending trade' };
    default:
      return null;
  }
}

function releasePlayerFromJail(
  state: GameState,
  playerId: string,
  cashDelta = 0,
  jailCardDelta = 0,
): GameState {
  return {
    ...state,
    players: updatePlayer(state.players, playerId, (p) => ({
      ...p,
      cash: p.cash + cashDelta,
      jailFreeCards: p.jailFreeCards + jailCardDelta,
      inJail: false,
      jailTurns: 0,
    })),
  };
}

function handlePayJailFine(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
): ApplyCommandResult {
  if (state.phase !== 'PRE_ROLL') return { ok: false, error: 'Wrong phase' };
  if (!active.inJail) return { ok: false, error: 'Not in jail' };
  if (active.cash < board.jailFine) {
    return { ok: false, error: 'Insufficient cash for jail fine' };
  }
  return {
    ok: true,
    state: releasePlayerFromJail(state, active.id, -board.jailFine),
    events: [{ type: 'RELEASED_FROM_JAIL', playerId: active.id, method: 'fine' }],
  };
}

function handleUseJailCard(state: GameState, active: PlayerState): ApplyCommandResult {
  if (state.phase !== 'PRE_ROLL') return { ok: false, error: 'Wrong phase' };
  if (!active.inJail) return { ok: false, error: 'Not in jail' };
  if (active.jailFreeCards <= 0) return { ok: false, error: 'No jail free card' };
  return {
    ok: true,
    state: releasePlayerFromJail(state, active.id, 0, -1),
    events: [{ type: 'RELEASED_FROM_JAIL', playerId: active.id, method: 'card' }],
  };
}

function handleThirdJailFailure(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
  total: number,
  events: DomainEvent[],
): ApplyCommandResult {
  if (active.cash < board.jailFine) {
    const nextState: GameState = {
      ...releasePlayerFromJail(state, active.id),
      phase: 'DEBT_RESOLUTION',
      pendingDebt: {
        debtorId: active.id,
        creditorId: 'bank',
        amount: board.jailFine,
        reason: '3rd turn Jail fine',
      },
    };
    return {
      ok: true,
      state: nextState,
      events: [
        ...events,
        { type: 'RELEASED_FROM_JAIL', playerId: active.id, method: 'third_turn_fine' },
        {
          type: 'DEBT_CREATED',
          debtorId: active.id,
          creditorId: 'bank',
          amount: board.jailFine,
          reason: '3rd turn Jail fine',
        },
      ],
    };
  }

  const paidState = releasePlayerFromJail(state, active.id, -board.jailFine);
  const moved = movePlayerBySteps(paidState, board, active.id, total, 'roll', total);
  return {
    ok: true,
    state: moved.state,
    events: [
      ...events,
      { type: 'RELEASED_FROM_JAIL', playerId: active.id, method: 'third_turn_fine' },
      ...moved.events,
    ],
  };
}

function handleJailRoll(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
  total: number,
  isDoubles: boolean,
  events: DomainEvent[],
): ApplyCommandResult {
  if (isDoubles) {
    const releasedState: GameState = {
      ...releasePlayerFromJail(state, active.id),
      doublesCount: 0,
    };
    const moved = movePlayerBySteps(releasedState, board, active.id, total, 'roll', total);
    return {
      ok: true,
      state: {
        ...moved.state,
        phase: moved.state.phase === 'PRE_ROLL' ? 'POST_ROLL' : moved.state.phase,
      },
      events: [
        ...events,
        { type: 'RELEASED_FROM_JAIL', playerId: active.id, method: 'doubles' },
        ...moved.events,
      ],
    };
  }

  const nextJailTurns = active.jailTurns + 1;
  if (nextJailTurns < 3) {
    return {
      ok: true,
      state: {
        ...state,
        players: updatePlayer(state.players, active.id, (p) => ({
          ...p,
          jailTurns: nextJailTurns,
        })),
        phase: 'POST_ROLL',
      },
      events,
    };
  }

  return handleThirdJailFailure(state, board, active, total, events);
}

function handleRollDice(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
): ApplyCommandResult {
  if (state.phase !== 'PRE_ROLL') return { ok: false, error: 'Wrong phase' };
  const r1 = rollDie(state.rngState);
  const r2 = rollDie(r1.nextState);
  const dice: [number, number] = [r1.die, r2.die];
  const total = dice[0] + dice[1];
  const isDoubles = dice[0] === dice[1];

  const rolledState: GameState = { ...state, rngState: r2.nextState, lastDice: dice };
  const events: DomainEvent[] = [{ type: 'DICE_ROLLED', playerId: active.id, dice, isDoubles }];

  if (active.inJail) {
    return handleJailRoll(rolledState, board, active, total, isDoubles, events);
  }

  const nextDoubles = isDoubles ? state.doublesCount + 1 : 0;
  const nextState: GameState = { ...rolledState, doublesCount: nextDoubles };

  if (nextDoubles >= 3) {
    const jailed = sendPlayerToJail(nextState, active.id, 'three_doubles');
    return { ok: true, state: jailed.state, events: [...events, ...jailed.events] };
  }

  const moved = movePlayerBySteps(nextState, board, active.id, total, 'roll', total);
  return { ok: true, state: moved.state, events: [...events, ...moved.events] };
}

function requireBuyDecisionTile(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
): { ok: true; tile: BuyableTileConfig } | { ok: false; error: string } {
  if (state.phase !== 'AWAITING_BUY_DECISION') return { ok: false, error: 'Wrong phase' };
  const tile = getTile(board, active.position);
  if (!isBuyableTile(tile)) return { ok: false, error: 'Tile not buyable' };
  return { ok: true, tile };
}

function handleBuyProperty(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
): ApplyCommandResult {
  const check = requireBuyDecisionTile(state, board, active);
  if (!check.ok) return check;
  const { tile } = check;
  if (getOwnership(state, tile.index)) return { ok: false, error: 'Already owned' };
  if (active.cash < tile.price) return { ok: false, error: 'Insufficient cash' };

  const nextState: GameState = {
    ...state,
    players: updatePlayer(state.players, active.id, (p) => ({
      ...p,
      cash: p.cash - tile.price,
    })),
    properties: setOwnership(state.properties, tile.index, {
      ownerId: active.id,
      houses: 0,
      mortgaged: false,
    }),
    tradeBlockedTiles: clearBlockedTilesForIndices(state.tradeBlockedTiles, [tile.index]),
    phase: getPostActionPhase(state),
    stats: recordPropertyBought(state.stats, active.id),
  };

  const events: DomainEvent[] = [
    { type: 'PROPERTY_BOUGHT', playerId: active.id, tileIndex: tile.index, price: tile.price },
    ...getNewlyCompletedMonopolies(state, nextState, board, active.id, [tile.index]),
  ];
  return { ok: true, state: nextState, events };
}

function handleDeclineProperty(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
): ApplyCommandResult {
  const check = requireBuyDecisionTile(state, board, active);
  if (!check.ok) return check;
  const started = startAuction(state, check.tile.index);
  return { ok: true, state: started.state, events: started.events };
}

function applyValidatedPropertyAction(
  check: ValidationResult,
  fallbackError: string,
  apply: () => { state: GameState; events: DomainEvent[] },
): ApplyCommandResult {
  if (!check.ok) return { ok: false, error: check.reason ?? fallbackError };
  const res = apply();
  return { ok: true, state: res.state, events: res.events };
}

function handleEndTurn(state: GameState, active: PlayerState): ApplyCommandResult {
  if (state.phase !== 'POST_ROLL') return { ok: false, error: 'Cannot end turn now' };
  const nextIdx = findNextNonBankruptPlayerIndex(state, state.activePlayerIndex);
  const nextPlayer = state.players[nextIdx]!;
  const nextTurn = state.turnNumber + 1;
  const updatedPlayers = updatePlayer(state.players, active.id, (p) => ({
    ...p,
    turnsTaken: p.turnsTaken + 1,
  }));

  if (state.houseRules.maxTurns !== null && nextTurn > state.houseRules.maxTurns) {
    const endedState: GameState = {
      ...state,
      players: updatedPlayers,
      turnNumber: nextTurn,
      doublesCount: 0,
      tradeProposedThisTurn: false,
      phase: 'GAME_OVER',
    };
    const winnerId = determineNetWorthWinner(endedState);
    return {
      ok: true,
      state: { ...endedState, winnerId },
      events: winnerId ? [{ type: 'GAME_WON', winnerId }] : [],
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      activePlayerIndex: nextIdx,
      turnNumber: nextTurn,
      phase: 'PRE_ROLL',
      doublesCount: 0,
      tradeProposedThisTurn: false,
      players: updatedPlayers,
    },
    events: [{ type: 'TURN_ENDED', nextPlayerId: nextPlayer.id, turnNumber: nextTurn }],
  };
}

export function handleActivePlayerCommand(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
  cmd: Exclude<
    GameCommand,
    {
      type:
        | 'PLACE_BID'
        | 'PASS_AUCTION'
        | 'SETTLE_DEBT'
        | 'DECLARE_BANKRUPTCY'
        | 'CONCEDE'
        | 'PROPOSE_TRADE'
        | 'ACCEPT_TRADE'
        | 'REJECT_TRADE'
        | 'CANCEL_TRADE'
        | 'UPDATE_TRADE_PREFERENCES';
    }
  >,
): ApplyCommandResult {
  switch (cmd.type) {
    case 'PAY_JAIL_FINE':
      return handlePayJailFine(state, board, active);
    case 'USE_JAIL_CARD':
      return handleUseJailCard(state, active);
    case 'ROLL_DICE':
      return handleRollDice(state, board, active);
    case 'BUY_PROPERTY':
      return handleBuyProperty(state, board, active);
    case 'DECLINE_PROPERTY':
      return handleDeclineProperty(state, board, active);
    case 'BUILD_HOUSE':
      return applyValidatedPropertyAction(
        canBuildHouse(state, board, cmd.playerId, cmd.tileIndex),
        'Cannot build',
        () => applyBuildHouse(state, board, cmd.playerId, cmd.tileIndex),
      );
    case 'SELL_HOUSE':
      return applyValidatedPropertyAction(
        canSellHouse(state, board, cmd.playerId, cmd.tileIndex),
        'Cannot sell',
        () => applySellHouse(state, board, cmd.playerId, cmd.tileIndex),
      );
    case 'MORTGAGE_PROPERTY':
      return applyValidatedPropertyAction(
        canMortgage(state, board, cmd.playerId, cmd.tileIndex),
        'Cannot mortgage',
        () => applyMortgage(state, board, cmd.playerId, cmd.tileIndex),
      );
    case 'UNMORTGAGE_PROPERTY':
      return applyValidatedPropertyAction(
        canUnmortgage(state, board, cmd.playerId, cmd.tileIndex),
        'Cannot unmortgage',
        () => applyUnmortgage(state, board, cmd.playerId, cmd.tileIndex),
      );
    case 'END_TURN':
      return handleEndTurn(state, active);
  }
}
