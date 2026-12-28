import type { DomainEvent } from '../events';
import type { BoardConfig, BuyableTileConfig, GameState, TileConfig } from '../types';
import {
  type CardMovementOps,
  type DebtChargeResult,
  drawAndResolveCard,
  type MovementOutcome,
} from './_internal/cards';
import {
  getOwnership,
  getPlayer,
  getPostActionPhase,
  getTile,
  isBuyableTile,
  recordRentPaid,
  updatePlayer,
} from './helpers';
import { calculateRent } from './rent';

/** Move playerId directly to Jail (tile 10), clear doublesCount, set POST_ROLL phase, and emit movement/jail events. */
export function sendPlayerToJail(
  state: GameState,
  playerId: string,
  reason: 'tile' | 'three_doubles' | 'card',
): MovementOutcome {
  const player = getPlayer(state, playerId)!;
  const nextState: GameState = {
    ...state,
    players: updatePlayer(state.players, playerId, (p) => ({
      ...p,
      position: 10,
      inJail: true,
      jailTurns: 0,
    })),
    doublesCount: 0,
    phase: 'POST_ROLL',
  };

  return {
    state: nextState,
    events: [
      {
        type: 'PLAYER_MOVED',
        playerId,
        from: player.position,
        to: 10,
        steps: 0,
        passedGo: false,
        reason: 'jail',
      },
      { type: 'SENT_TO_JAIL', playerId, reason },
    ],
  };
}

function chargeOrCreateDebt(
  state: GameState,
  debtorId: string,
  creditorId: string,
  amount: number,
  reason: string,
): DebtChargeResult {
  if (amount <= 0) return { state, events: [], enteredDebt: false };
  const debtor = getPlayer(state, debtorId)!;
  if (debtor.cash >= amount) {
    let nextPlayers = updatePlayer(state.players, debtorId, (p) => ({
      ...p,
      cash: p.cash - amount,
    }));
    if (creditorId !== 'bank') {
      nextPlayers = updatePlayer(nextPlayers, creditorId, (p) => ({
        ...p,
        cash: p.cash + amount,
      }));
    }
    return {
      state: { ...state, players: nextPlayers },
      events: [],
      enteredDebt: false,
    };
  }

  return {
    state: {
      ...state,
      phase: 'DEBT_RESOLUTION',
      pendingDebt: { debtorId, creditorId, amount, reason },
    },
    events: [{ type: 'DEBT_CREATED', debtorId, creditorId, amount, reason }],
    enteredDebt: true,
  };
}

interface CompleteMoveOptions {
  state: GameState;
  board: BoardConfig;
  playerId: string;
  from: number;
  to: number;
  steps: number;
  passedGo: boolean;
  reason: 'roll' | 'card';
  diceTotal: number;
}

function completePlayerMove(opts: CompleteMoveOptions): MovementOutcome {
  const { state, board, playerId, from, to, steps, passedGo, reason, diceTotal } = opts;
  const goAmount =
    passedGo && to === 0 && state.houseRules.doubleGoOnExactLand
      ? board.goSalary * 2
      : board.goSalary;

  const movedState: GameState = {
    ...state,
    players: updatePlayer(state.players, playerId, (p) => ({
      ...p,
      position: to,
      cash: passedGo ? p.cash + goAmount : p.cash,
    })),
  };

  const events: DomainEvent[] = [
    { type: 'PLAYER_MOVED', playerId, from, to, steps, passedGo, reason },
  ];
  if (passedGo) {
    events.push({ type: 'PASSED_GO', playerId, amount: goAmount });
  }

  const landed = resolveTileLanding(movedState, board, playerId, diceTotal);
  return { state: landed.state, events: [...events, ...landed.events] };
}

/** Move player directly to targetTile (optionally collecting GO salary) and resolve tile landing. */
export function movePlayerToTile(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  targetTile: number,
  collectGo: boolean,
  reason: 'roll' | 'card',
  diceTotal: number,
): MovementOutcome {
  const from = getPlayer(state, playerId)!.position;
  const rawSteps = (targetTile - from + 40) % 40;
  const passedGo = collectGo && targetTile !== from && targetTile < from;
  const steps = rawSteps === 0 && passedGo ? 40 : rawSteps;
  return completePlayerMove({
    state,
    board,
    playerId,
    from,
    to: targetTile,
    steps,
    passedGo,
    reason,
    diceTotal,
  });
}

/** Move player by a signed step delta, awarding GO salary when wrapping forward, and resolve landing. */
export function movePlayerBySteps(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  delta: number,
  reason: 'roll' | 'card',
  diceTotal: number,
): MovementOutcome {
  const from = getPlayer(state, playerId)!.position;
  const raw = from + delta;
  const to = ((raw % 40) + 40) % 40;
  const passedGo = delta > 0 && raw >= 40;
  return completePlayerMove({
    state,
    board,
    playerId,
    from,
    to,
    steps: Math.abs(delta),
    passedGo,
    reason,
    diceTotal,
  });
}

const cardMovementOps: CardMovementOps = {
  sendPlayerToJail,
  chargeOrCreateDebt,
  movePlayerToTile,
  movePlayerBySteps,
};

function resolveTaxLanding(
  state: GameState,
  playerId: string,
  tile: Extract<TileConfig, { kind: 'tax' }>,
): MovementOutcome {
  const res = chargeOrCreateDebt(state, playerId, 'bank', tile.amount, `Tax: ${tile.name.en}`);
  if (res.enteredDebt) {
    return { state: res.state, events: res.events };
  }
  const nextPool = res.state.houseRules.freeParkingJackpot
    ? res.state.freeParkingPool + tile.amount
    : res.state.freeParkingPool;
  return {
    state: {
      ...res.state,
      freeParkingPool: nextPool,
      phase: getPostActionPhase(res.state),
    },
    events: [{ type: 'TAX_PAID', playerId, tileIndex: tile.index, amount: tile.amount }],
  };
}

function resolveBuyableLanding(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  tile: BuyableTileConfig,
  diceTotal: number,
): MovementOutcome {
  const ownership = getOwnership(state, tile.index);
  const clearedState = state.rentOverride ? { ...state, rentOverride: null } : state;

  if (!ownership) {
    return { state: { ...clearedState, phase: 'AWAITING_BUY_DECISION' }, events: [] };
  }

  if (ownership.ownerId === playerId || ownership.mortgaged) {
    return { state: { ...clearedState, phase: getPostActionPhase(clearedState) }, events: [] };
  }

  const rent = calculateRent(state, board, tile.index, diceTotal);
  const res = chargeOrCreateDebt(
    clearedState,
    playerId,
    ownership.ownerId,
    rent,
    `Rent: ${tile.name.en}`,
  );
  if (res.enteredDebt) {
    return { state: res.state, events: res.events };
  }
  return {
    state: {
      ...res.state,
      stats: recordRentPaid(res.state.stats, playerId, ownership.ownerId, tile.index, rent),
      phase: getPostActionPhase(res.state),
    },
    events: [
      {
        type: 'RENT_PAID',
        fromPlayerId: playerId,
        toPlayerId: ownership.ownerId,
        tileIndex: tile.index,
        amount: rent,
      },
    ],
  };
}

function resolveFreeParkingLanding(state: GameState, playerId: string): MovementOutcome {
  const amount = state.freeParkingPool;
  return {
    state: {
      ...state,
      freeParkingPool: 0,
      players: updatePlayer(state.players, playerId, (p) => ({
        ...p,
        cash: p.cash + amount,
      })),
      phase: getPostActionPhase(state),
    },
    events: [{ type: 'FREE_PARKING_COLLECTED', playerId, amount }],
  };
}

/** Resolve landing effects (tax, card draw, buy decision, rent, Free Parking, or Go To Jail) for playerId's current tile. */
export function resolveTileLanding(
  state: GameState,
  board: BoardConfig,
  playerId: string,
  diceTotal: number,
): MovementOutcome {
  const player = getPlayer(state, playerId)!;
  const tile = getTile(board, player.position);

  if (tile.kind === 'goToJail') {
    return sendPlayerToJail(state, playerId, 'tile');
  }
  if (tile.kind === 'tax') {
    return resolveTaxLanding(state, playerId, tile);
  }
  if (tile.kind === 'chance' || tile.kind === 'chest') {
    return drawAndResolveCard(state, board, playerId, tile.kind, diceTotal, cardMovementOps);
  }
  if (isBuyableTile(tile)) {
    return resolveBuyableLanding(state, board, playerId, tile, diceTotal);
  }
  if (
    tile.kind === 'freeParking' &&
    state.houseRules.freeParkingJackpot &&
    state.freeParkingPool > 0
  ) {
    return resolveFreeParkingLanding(state, playerId);
  }

  // go, jail (just visiting), freeParking
  return {
    state: { ...state, phase: getPostActionPhase(state) },
    events: [],
  };
}
