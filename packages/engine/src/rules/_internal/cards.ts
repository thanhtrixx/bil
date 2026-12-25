import type { DomainEvent } from '../../events';
import type { BoardConfig, CardConfig, CardDeckType, GameState } from '../../types';
import {
  getNonBankruptPlayers,
  getPlayer,
  getPostActionPhase,
  getTile,
  updatePlayer,
} from '../helpers';

export interface MovementOutcome {
  state: GameState;
  events: DomainEvent[];
}

export interface DebtChargeResult extends MovementOutcome {
  enteredDebt: boolean;
}

export interface CardMovementOps {
  sendPlayerToJail: (
    state: GameState,
    playerId: string,
    reason: 'tile' | 'three_doubles' | 'card',
  ) => MovementOutcome;
  chargeOrCreateDebt: (
    state: GameState,
    debtorId: string,
    creditorId: string,
    amount: number,
    reason: string,
  ) => DebtChargeResult;
  movePlayerToTile: (
    state: GameState,
    board: BoardConfig,
    playerId: string,
    targetTile: number,
    collectGo: boolean,
    reason: 'roll' | 'card',
    diceTotal: number,
  ) => MovementOutcome;
  movePlayerBySteps: (
    state: GameState,
    board: BoardConfig,
    playerId: string,
    delta: number,
    reason: 'roll' | 'card',
    diceTotal: number,
  ) => MovementOutcome;
}

function chargeBankCardFee(
  state: GameState,
  playerId: string,
  amount: number,
  reason: string,
  events: DomainEvent[],
  ops: CardMovementOps,
): MovementOutcome {
  const res = ops.chargeOrCreateDebt(state, playerId, 'bank', amount, reason);
  if (res.enteredDebt) {
    return { state: res.state, events: [...events, ...res.events] };
  }
  const nextPool = res.state.houseRules.freeParkingJackpot
    ? res.state.freeParkingPool + amount
    : res.state.freeParkingPool;
  return {
    state: { ...res.state, freeParkingPool: nextPool, phase: getPostActionPhase(res.state) },
    events: [...events, ...res.events],
  };
}

function applyCashDeltaCard(
  state: GameState,
  playerId: string,
  amount: number,
  reason: string,
  events: DomainEvent[],
  ops: CardMovementOps,
): MovementOutcome {
  if (amount >= 0) {
    return {
      state: {
        ...state,
        players: updatePlayer(state.players, playerId, (p) => ({
          ...p,
          cash: p.cash + amount,
        })),
        phase: getPostActionPhase(state),
      },
      events,
    };
  }
  return chargeBankCardFee(state, playerId, Math.abs(amount), reason, events, ops);
}

function applyRepairsCard(
  state: GameState,
  playerId: string,
  perHouse: number,
  perHotel: number,
  reason: string,
  events: DomainEvent[],
  ops: CardMovementOps,
): MovementOutcome {
  let total = 0;
  for (const own of Object.values(state.properties)) {
    if (own.ownerId !== playerId || own.houses <= 0) continue;
    total += own.houses === 5 ? perHotel : own.houses * perHouse;
  }
  if (total === 0) {
    return { state: { ...state, phase: getPostActionPhase(state) }, events };
  }
  return chargeBankCardFee(state, playerId, total, reason, events, ops);
}

function applyCollectFromEachCard(
  state: GameState,
  playerId: string,
  amount: number,
  events: DomainEvent[],
): MovementOutcome {
  const others = getNonBankruptPlayers(state).filter((p) => p.id !== playerId);
  let collected = 0;
  let players = [...state.players];
  for (const other of others) {
    const paid = Math.min(other.cash, amount);
    collected += paid;
    players = updatePlayer(players, other.id, (p) => ({ ...p, cash: p.cash - paid }));
  }
  players = updatePlayer(players, playerId, (p) => ({ ...p, cash: p.cash + collected }));
  return { state: { ...state, players, phase: getPostActionPhase(state) }, events };
}

function applyPayEachCard(
  state: GameState,
  playerId: string,
  amount: number,
  reason: string,
  events: DomainEvent[],
  ops: CardMovementOps,
): MovementOutcome {
  const others = getNonBankruptPlayers(state).filter((p) => p.id !== playerId);
  const total = others.length * amount;
  const drawer = getPlayer(state, playerId)!;
  if (drawer.cash >= total) {
    let players = updatePlayer(state.players, playerId, (p) => ({
      ...p,
      cash: p.cash - total,
    }));
    for (const other of others) {
      players = updatePlayer(players, other.id, (p) => ({ ...p, cash: p.cash + amount }));
    }
    return { state: { ...state, players, phase: getPostActionPhase(state) }, events };
  }
  // If short on cash, owe the bank the total so player can liquidate or go bankrupt cleanly
  const res = ops.chargeOrCreateDebt(state, playerId, 'bank', total, reason);
  return { state: res.state, events: [...events, ...res.events] };
}

function findNearestTileOfKind(
  board: BoardConfig,
  startPos: number,
  targetKind: 'station' | 'utility',
): number {
  for (let offset = 1; offset <= 40; offset++) {
    const idx = (startPos + offset) % 40;
    if (getTile(board, idx).kind === targetKind) {
      return idx;
    }
  }
  return startPos;
}

function applyMoveNearestCard(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  targetKind: 'station' | 'utility',
  diceTotal: number,
  events: DomainEvent[],
  ops: CardMovementOps,
): MovementOutcome {
  const pos = getPlayer(state, playerId)!.position;
  const target = findNearestTileOfKind(board, pos, targetKind);
  const stateWithOverride: GameState = {
    ...state,
    rentOverride: {
      tileIndex: target,
      multiplier: targetKind === 'station' ? 2 : 10,
      mode: targetKind === 'station' ? 'station_double' : 'utility_10x',
    },
  };
  const moved = ops.movePlayerToTile(
    stateWithOverride,
    board,
    playerId,
    target,
    true,
    'card',
    diceTotal,
  );
  return { state: moved.state, events: [...events, ...moved.events] };
}

function resolveCardEffect(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  card: CardConfig,
  diceTotal: number,
  events: DomainEvent[],
  ops: CardMovementOps,
): MovementOutcome {
  const eff = card.effect;
  switch (eff.type) {
    case 'goToJail': {
      const jailed = ops.sendPlayerToJail(state, playerId, 'card');
      return { state: jailed.state, events: [...events, ...jailed.events] };
    }
    case 'getOutOfJailFree':
      return {
        state: {
          ...state,
          players: updatePlayer(state.players, playerId, (p) => ({
            ...p,
            jailFreeCards: p.jailFreeCards + 1,
          })),
          phase: getPostActionPhase(state),
        },
        events,
      };
    case 'cashDelta':
      return applyCashDeltaCard(state, playerId, eff.amount, card.text.en, events, ops);
    case 'repairs':
      return applyRepairsCard(
        state,
        playerId,
        eff.perHouse,
        eff.perHotel,
        card.text.en,
        events,
        ops,
      );
    case 'collectFromEach':
      return applyCollectFromEachCard(state, playerId, eff.amount, events);
    case 'payEach':
      return applyPayEachCard(state, playerId, eff.amount, card.text.en, events, ops);
    case 'moveTo': {
      const moved = ops.movePlayerToTile(
        state,
        board,
        playerId,
        eff.tileIndex,
        eff.collectGo,
        'card',
        diceTotal,
      );
      return { state: moved.state, events: [...events, ...moved.events] };
    }
    case 'moveRelative': {
      const moved = ops.movePlayerBySteps(state, board, playerId, eff.delta, 'card', diceTotal);
      return { state: moved.state, events: [...events, ...moved.events] };
    }
    case 'moveNearest':
      return applyMoveNearestCard(state, board, playerId, eff.targetKind, diceTotal, events, ops);
  }
}

export function drawAndResolveCard(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  deck: CardDeckType,
  diceTotal: number,
  ops: CardMovementOps,
): MovementOutcome {
  const deckIds = deck === 'chance' ? state.chanceDeck : state.chestDeck;
  const cardId = deckIds[0]!;
  const rotatedDeck = [...deckIds.slice(1), cardId];
  const cardPool = deck === 'chance' ? board.chanceCards : board.chestCards;
  const card: CardConfig = cardPool.find((c) => c.id === cardId) ?? cardPool[0]!;

  const nextState: GameState = {
    ...state,
    chanceDeck: deck === 'chance' ? rotatedDeck : state.chanceDeck,
    chestDeck: deck === 'chest' ? rotatedDeck : state.chestDeck,
  };

  const events: DomainEvent[] = [
    { type: 'CARD_DRAWN', playerId, deck, cardId: card.id, text: card.text },
  ];

  return resolveCardEffect(nextState, board, playerId, card, diceTotal, events, ops);
}
