import { type DomainEvent, type GameState, getBoardConfig, getPlayer } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import type { EnqueueContext } from './types';

let nextVfxId = 1;

function formatBadgeMoney(ctx: EnqueueContext, signedAmount: number): string {
  return formatMoney(signedAmount, getBoardConfig(ctx.nextState.mapId).currencySymbol, {
    signed: true,
  });
}

function getPlayerTile(state: GameState, playerId: string, fallback = 0): number {
  return getPlayer(state, playerId)?.position ?? fallback;
}

function pushBurst(ctx: EnqueueContext, tileIndex: number, color: string, duration: number): void {
  ctx.bursts.push({ id: nextVfxId++, tileIndex, color, age: 0, duration });
}

function pushBadge(
  ctx: EnqueueContext,
  tileIndex: number,
  text: string,
  color: string,
  duration: number,
): void {
  ctx.floatingBadges.push({ id: nextVfxId++, tileIndex, text, color, age: 0, duration });
}

function pushCoinArc(
  ctx: EnqueueContext,
  fromTile: number | 'center',
  toTile: number | 'center',
  duration: number,
  count: number,
): void {
  ctx.coinArcs.push({ id: nextVfxId++, fromTile, toTile, age: 0, duration, count });
}

function pushConfetti(
  ctx: EnqueueContext,
  tileIndex: number | 'center',
  duration: number,
  seed: number,
): void {
  ctx.confetti.push({ id: nextVfxId++, tileIndex, age: 0, duration, seed });
}

function pushCoinAndBadge(
  ctx: EnqueueContext,
  spec: {
    fromTile: number | 'center';
    toTile: number | 'center';
    badgeTile: number;
    text: string;
    color: string;
    coinDuration: number;
    badgeDuration: number;
    count: number;
  },
): void {
  pushCoinArc(ctx, spec.fromTile, spec.toTile, spec.coinDuration, spec.count);
  pushBadge(ctx, spec.badgeTile, spec.text, spec.color, spec.badgeDuration);
}

function handlePlayerMoved(
  ev: Extract<DomainEvent, { type: 'PLAYER_MOVED' }>,
  ctx: EnqueueContext,
): void {
  if (ev.reason === 'jail' || ev.steps === 0) {
    ctx.positions[ev.playerId] = ev.to;
    return;
  }

  const path: number[] = [];
  const dir = ev.to === (ev.from + ev.steps) % 40 ? 1 : -1;
  for (let s = 1; s <= ev.steps; s++) {
    path.push((((ev.from + dir * s) % 40) + 40) % 40);
  }
  if (path.length === 0) return;

  ctx.positions[ev.playerId] = ev.from;
  const p = getPlayer(ctx.nextState, ev.playerId);
  ctx.hop = {
    playerId: ev.playerId,
    path,
    stepIndex: 0,
    stepProgress: 0,
    inJail: p?.inJail ?? false,
  };
}

function handlePropertyAcquisition(tileIndex: number, amount: number, ctx: EnqueueContext): void {
  pushBurst(ctx, tileIndex, '#eab308', 0.9);
  pushCoinAndBadge(ctx, {
    fromTile: tileIndex,
    toTile: 'center',
    badgeTile: tileIndex,
    text: formatBadgeMoney(ctx, -amount),
    color: '#f59e0b',
    coinDuration: 0.75,
    badgeDuration: 1.5,
    count: 4,
  });
}

type EventHandlerMap = {
  [K in DomainEvent['type']]?: (ev: Extract<DomainEvent, { type: K }>, ctx: EnqueueContext) => void;
};

const EVENT_HANDLERS: EventHandlerMap = {
  DICE_ROLLED: (ev, ctx) => {
    ctx.dice = { values: ev.dice, rolling: true, progress: 0, key: ctx.dice.key + 1 };
  },
  PLAYER_MOVED: handlePlayerMoved,
  HOUSE_BUILT: (ev, ctx) => {
    ctx.popTimes[ev.tileIndex] = performance.now();
    pushBurst(ctx, ev.tileIndex, ev.houses === 5 ? '#facc15' : '#22c55e', 0.9);
    pushBadge(ctx, ev.tileIndex, formatBadgeMoney(ctx, -ev.cost), '#f59e0b', 1.3);
    if (ev.houses === 5) {
      pushConfetti(ctx, ev.tileIndex, 1.6, ev.tileIndex * 31 + 7);
    }
  },
  HOUSE_SOLD: (ev, ctx) => {
    pushBurst(ctx, ev.tileIndex, '#38bdf8', 0.75);
    pushBadge(ctx, ev.tileIndex, formatBadgeMoney(ctx, ev.refund), '#22c55e', 1.3);
  },
  PROPERTY_MORTGAGED: (ev, ctx) => {
    pushCoinAndBadge(ctx, {
      fromTile: 'center',
      toTile: ev.tileIndex,
      badgeTile: ev.tileIndex,
      text: formatBadgeMoney(ctx, ev.amount),
      color: '#38bdf8',
      coinDuration: 0.75,
      badgeDuration: 1.4,
      count: 4,
    });
  },
  PROPERTY_UNMORTGAGED: (ev, ctx) => {
    pushCoinAndBadge(ctx, {
      fromTile: ev.tileIndex,
      toTile: 'center',
      badgeTile: ev.tileIndex,
      text: formatBadgeMoney(ctx, -ev.cost),
      color: '#f59e0b',
      coinDuration: 0.75,
      badgeDuration: 1.4,
      count: 4,
    });
  },
  TRADE_ACCEPTED: (ev, ctx) => {
    pushConfetti(ctx, getPlayerTile(ctx.nextState, ev.fromPlayerId, 0), 1.4, 55);
  },
  PROPERTY_BOUGHT: (ev, ctx) => handlePropertyAcquisition(ev.tileIndex, ev.price, ctx),
  AUCTION_WON: (ev, ctx) => handlePropertyAcquisition(ev.tileIndex, ev.amount, ctx),
  PASSED_GO: (ev, ctx) => {
    pushBurst(ctx, 0, '#facc15', 1.0);
    pushCoinAndBadge(ctx, {
      fromTile: 'center',
      toTile: getPlayerTile(ctx.nextState, ev.playerId, 0),
      badgeTile: 0,
      text: formatBadgeMoney(ctx, ev.amount),
      color: '#22c55e',
      coinDuration: 0.85,
      badgeDuration: 1.5,
      count: 6,
    });
  },
  RENT_PAID: (ev, ctx) => {
    pushCoinAndBadge(ctx, {
      fromTile: ev.tileIndex,
      toTile: getPlayerTile(ctx.nextState, ev.toPlayerId, ev.tileIndex),
      badgeTile: ev.tileIndex,
      text: formatBadgeMoney(ctx, -ev.amount),
      color: '#ef4444',
      coinDuration: 0.85,
      badgeDuration: 1.5,
      count: 6,
    });
  },
  TAX_PAID: (ev, ctx) => {
    pushCoinAndBadge(ctx, {
      fromTile: ev.tileIndex,
      toTile: 'center',
      badgeTile: ev.tileIndex,
      text: formatBadgeMoney(ctx, -ev.amount),
      color: '#ef4444',
      coinDuration: 0.8,
      badgeDuration: 1.5,
      count: 5,
    });
  },
  FREE_PARKING_COLLECTED: (ev, ctx) => {
    pushCoinAndBadge(ctx, {
      fromTile: 'center',
      toTile: getPlayerTile(ctx.nextState, ev.playerId, 20),
      badgeTile: 20,
      text: formatBadgeMoney(ctx, ev.amount),
      color: '#22c55e',
      coinDuration: 0.9,
      badgeDuration: 1.5,
      count: 8,
    });
    pushConfetti(ctx, 20, 1.6, 2026);
  },
  CARD_DRAWN: (ev, ctx) => {
    ctx.cardFlip = { id: nextVfxId++, deck: ev.deck, age: 0, duration: 1.25 };
    const positiveMatch = /\+\$(\d+)|collect \$(\d+)|nhận \$(\d+)|\$(\d+)/i.exec(ev.text.en);
    const isPositive = positiveMatch !== null && !/pay|fine|tax|repairs/i.test(ev.text.en);
    if (isPositive) {
      pushCoinArc(ctx, 'center', getPlayerTile(ctx.nextState, ev.playerId, 0), 0.85, 5);
    }
  },
  SENT_TO_JAIL: (_ev, ctx) => {
    ctx.jailAnim = { mode: 'drop', age: 0, duration: 0.75 };
    pushBadge(ctx, 10, 'JAIL!', '#f97316', 1.5);
  },
  RELEASED_FROM_JAIL: (_ev, ctx) => {
    ctx.jailAnim = { mode: 'rise', age: 0, duration: 0.65 };
  },
  MONOPOLY_COMPLETED: (ev, ctx) => {
    ctx.monopolyFlash = {
      id: nextVfxId++,
      tileIndices: ev.tileIndices,
      color: '#facc15',
      age: 0,
      duration: 1.4,
    };
    pushConfetti(
      ctx,
      ev.tileIndices[0] ?? 0,
      1.6,
      ev.tileIndices.reduce((a, b) => a + b, 11),
    );
  },
  GAME_WON: (ev, ctx) => {
    const winTile = getPlayerTile(ctx.nextState, ev.winnerId, 0);
    pushConfetti(ctx, 'center', 2.2, 777);
    pushConfetti(ctx, winTile, 2.2, 888);
  },
};

export function applyEventToContext(ev: DomainEvent, ctx: EnqueueContext): void {
  const handler = EVENT_HANDLERS[ev.type] as
    | ((event: DomainEvent, context: EnqueueContext) => void)
    | undefined;
  handler?.(ev, ctx);
}
