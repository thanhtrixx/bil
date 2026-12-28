import { clamp } from '@bil/shared';
import type { CardFlightItem, CardInstancePose } from '../Card3D';
import type { ChipStackEntry } from '../ChipStack3D';
import { CARD_THICKNESS } from '../cardMotion';
import { formatStandardCardFaceKey } from '../cardTextures';
import type { TabletopCoinArcSpec, TabletopConfettiSpec } from '../TabletopVfx';
import { advanceTimedList } from '../tabletopInstanceUtils';
import type { XiDachStageCardRef, XiDachStageSeat } from '../XiDachStage3D';

/** 3D position or rotation tuple used by the Xì Dách stage math helpers. */
export type XiDachVec3 = readonly [number, number, number];

/** Gameplay phase accepted by the 3D Xì Dách stage. */
export type XiDachPhase = 'BETTING' | 'PLAYER_TURNS' | 'DEALER_TURN' | 'REVEALED' | 'GAME_OVER';

/** Computed table slot position and orientation for a Xì Dách seat. */
export type XiDachSeatSlot = {
  seat: XiDachStageSeat;
  pos: XiDachVec3;
  yaw: number;
  ringAngle: number;
};

/** Previous/next stage snapshot compared during effect synchronization. */
export type XiDachSnap = {
  phase: XiDachPhase;
  dealNonce: number;
  revealNonce: number;
  countsKey: string;
};

/** Mutable animation queues sampled per frame for Xì Dách cards and VFX. */
export type XiDachAnimState = {
  flights: CardFlightItem[];
  coinArcs: TabletopCoinArcSpec[];
  confetti: TabletopConfettiSpec[];
};

/** Mutable diff-tracking state for Xì Dách deal and reveal waves. */
export type XiDachTrackState = {
  counts: Map<string, number>;
  visIds: Set<string>;
  dealt: boolean;
  settled: boolean;
};

/** Callback toggling hidden card instance IDs during a flip wave. */
export type XiDachFlipCb = (ids: string[], ms: number) => void;

/** Synchronization context passed into Xì Dách event diffing. */
export type XiDachSyncCtx = {
  anim: XiDachAnimState;
  slots: readonly XiDachSeatSlot[];
  track: XiDachTrackState;
  onFlip: XiDachFlipCb;
};

/** Dealer shoe world origin for dealt card flights. */
export const XI_DACH_SHOE_POS: XiDachVec3 = [1.95, 0, -1.95];

const DEALER_COIN: XiDachVec3 = [0, 0.15, -1.85];
const SHOE_ROT: XiDachVec3 = [0, -0.18, Math.PI];

/** Returns the visible or face-down card count for a seat. */
export const xiDachCardCount = (s: XiDachStageSeat): number =>
  s.visibleCards?.length ?? Math.max(0, s.handCount);

/** Builds a seat-id to card-count lookup map from seated slots. */
export const xiDachCountsMap = (sl: readonly XiDachSeatSlot[]): Map<string, number> =>
  new Map(sl.map((s) => [s.seat.id, xiDachCardCount(s.seat)]));

/** Collects seat IDs currently exposing at least one visible card. */
export const xiDachVisIds = (sl: readonly XiDachSeatSlot[]): Set<string> =>
  new Set(sl.filter((s) => s.seat.visibleCards?.length).map((s) => s.seat.id));

/** Returns true when a Xì Dách phase is a terminal reveal or game-over state. */
export const isXiDachEndPhase = (p: XiDachPhase): boolean => p === 'REVEALED' || p === 'GAME_OVER';

const faceKey = (r?: XiDachStageCardRef) =>
  r ? formatStandardCardFaceKey(r.suit, r.rank) : 'spades:A';

function seatAngles(n: number, hasLocal: boolean): number[] {
  if (n <= 0) return [];
  if (!hasLocal) {
    const h = n === 1 ? 0 : Math.min(1.56, 0.44 * (n - 1));
    return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -h + (i * 2 * h) / (n - 1)));
  }
  const side = (c: number, sg: number) =>
    Array.from({ length: c }, (_, i) => sg * (c === 1 ? 0.96 : 0.64 + (i * 1.02) / (c - 1)));
  return [...side(Math.ceil((n - 1) / 2), -1).reverse(), 0, ...side(Math.floor((n - 1) / 2), 1)];
}

/** Places the dealer and up to seven bettors into tabletop arc slots. */
export function buildXiDachSlots(seats: readonly XiDachStageSeat[]): XiDachSeatSlot[] {
  const out: XiDachSeatSlot[] = [];
  const dealer = seats.find((s) => s.isDealer);
  if (dealer) out.push({ seat: dealer, pos: [0, 0, -2], yaw: 0, ringAngle: -Math.PI / 2 });
  const bettors = seats.filter((s) => !s.isDealer).slice(0, 7);
  const localIdx = bettors.findIndex((s) => s.isLocal);
  const angles = seatAngles(bettors.length, localIdx >= 0);
  const others = localIdx >= 0 ? bettors.filter((_, i) => i !== localIdx) : bettors;
  const centerIdx = localIdx >= 0 ? angles.indexOf(0) : -1;
  let k = 0;
  angles.forEach((a, i) => {
    const seat = i === centerIdx ? bettors[localIdx] : others[k++];
    if (!seat) return;
    const [x, z] = i === centerIdx ? [0, 2.26] : [Math.sin(a) * 3.35, Math.cos(a) * 2.26];
    const yaw = i === centerIdx ? 0 : clamp(a * 0.36, -0.62, 0.62);
    out.push({ seat, pos: [x, 0, z], yaw, ringAngle: Math.atan2(z, x) });
  });
  return out;
}

function cardPose(s: XiDachSeatSlot, i: number, total: number): { pos: XiDachVec3; yaw: number } {
  const u = total <= 1 ? 0 : i - (total - 1) * 0.5;
  const [lx, lz] = [u * (total > 4 ? 0.31 : 0.36), u * u * 0.025];
  const [c, sn] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  const x = s.pos[0] + lx * c + lz * sn;
  const z = s.pos[2] - lx * sn + lz * c;
  return { pos: [x, CARD_THICKNESS * (0.5 + i * 1.08), z], yaw: s.yaw - u * 0.045 };
}

function seatCardPoses(s: XiDachSeatSlot, hidden: ReadonlySet<string>): CardInstancePose[] {
  const total = xiDachCardCount(s.seat);
  const out: CardInstancePose[] = [];
  for (let i = 0; i < total; i++) {
    const ref = s.seat.visibleCards?.[i];
    const id = ref ? `${s.seat.id}:${ref.id}` : `${s.seat.id}:b:${i}`;
    if (hidden.has(id)) continue;
    const p = cardPose(s, i, total);
    out.push({
      id,
      faceKey: faceKey(ref),
      position: p.pos,
      rotation: [0, p.yaw, ref ? 0 : Math.PI],
    });
  }
  return out;
}

/** Builds posed card instances for all seated Xì Dách hands, excluding actively flipping cards. */
export const buildXiDachHandCards = (
  slots: readonly XiDachSeatSlot[],
  hidden: ReadonlySet<string>,
): CardInstancePose[] => slots.flatMap((s) => seatCardPoses(s, hidden));

/** Builds wager chip stack entries inward from each betting seat. */
export const buildXiDachChips = (slots: readonly XiDachSeatSlot[]): ChipStackEntry[] =>
  slots
    .filter((s) => !s.seat.isDealer && s.seat.betAmount > 0)
    .map((s) => {
      const k = 1 - 0.78 / (Math.hypot(s.pos[0], s.pos[2]) || 1);
      return { id: s.seat.id, position: [s.pos[0] * k, 0, s.pos[2] * k], amount: s.seat.betAmount };
    });

function pushDeal(
  s: XiDachSeatSlot,
  idx: number,
  total: number,
  delay: number,
  out: CardFlightItem[],
) {
  if (out.length >= 32) return;
  const p = cardPose(s, idx, total);
  const ref = s.seat.visibleCards?.[idx];
  out.push({
    from: [XI_DACH_SHOE_POS[0], 0.2, XI_DACH_SHOE_POS[2]],
    to: p.pos,
    faceKey: faceKey(ref),
    age: -delay * 0.06,
    duration: 0.42,
    arcHeight: 0.85,
    startRot: SHOE_ROT,
    targetRot: [0, p.yaw, ref ? 0 : Math.PI],
    faceDown: !ref,
  });
}

function openDealFlights(slots: readonly XiDachSeatSlot[]): CardFlightItem[] {
  const out: CardFlightItem[] = [];
  for (const r of [0, 1]) {
    for (const s of slots) {
      if (r < Math.min(2, s.seat.handCount || 2)) {
        pushDeal(s, r, Math.max(s.seat.handCount, 2), out.length, out);
      }
    }
  }
  return out;
}

function appendHits(
  slots: readonly XiDachSeatSlot[],
  prev: ReadonlyMap<string, number>,
  out: CardFlightItem[],
): boolean {
  let added = 0;
  for (const s of slots) {
    const cur = xiDachCardCount(s.seat);
    for (let i = prev.get(s.seat.id) ?? 0; i < cur; i++) pushDeal(s, i, cur, added++, out);
  }
  return added > 0;
}

function buildFlips(slots: readonly XiDachSeatSlot[], prevVis: ReadonlySet<string>) {
  const flights: CardFlightItem[] = [];
  const hiddenIds: string[] = [];
  for (const s of slots) {
    if (prevVis.has(s.seat.id)) continue;
    const vis = s.seat.visibleCards ?? [];
    for (let i = 0; i < vis.length && flights.length < 32; i++) {
      const ref = vis[i]!;
      const p = cardPose(s, i, vis.length);
      const pos: XiDachVec3 = [p.pos[0], p.pos[1] + 0.004, p.pos[2]];
      flights.push({
        from: pos,
        to: pos,
        faceKey: faceKey(ref),
        age: -flights.length * 0.055,
        duration: 0.42,
        arcHeight: 0.44,
        startRot: [0, p.yaw, Math.PI],
        targetRot: [0, p.yaw, 0],
        mode: 'flip',
      });
      hiddenIds.push(`${s.seat.id}:${ref.id}`);
    }
  }
  const ms = flights.length > 0 ? Math.ceil(((flights.length - 1) * 0.055 + 0.48) * 1000) : 0;
  return { flights, hiddenIds, ms };
}

function coinArc(s: XiDachSeatSlot): TabletopCoinArcSpec | null {
  const d = s.seat.isDealer ? 0 : (s.seat.settlementDelta ?? 0);
  if (d === 0) return null;
  const pt: XiDachVec3 = [s.pos[0], 0.14, s.pos[2]];
  const count = clamp(Math.round(Math.abs(d) / 50), 4, 8);
  const [from, to, arcHeight]: [XiDachVec3, XiDachVec3, number] =
    d > 0 ? [DEALER_COIN, pt, 1.35] : [pt, DEALER_COIN, 1.2];
  return { from, to, count, age: 0, duration: d > 0 ? 0.92 : 0.85, arcHeight };
}

function buildVfx(slots: readonly XiDachSeatSlot[], phase: XiDachPhase, seed: number) {
  const coinArcs = slots.map(coinArc).filter((x): x is TabletopCoinArcSpec => x !== null);
  const bigWin = slots.some((s) => !s.seat.isDealer && (s.seat.settlementDelta ?? 0) >= 100);
  const confetti: TabletopConfettiSpec[] =
    phase === 'GAME_OVER' || bigWin
      ? [{ origin: [0, 0.35, 0], seed: seed * 53 + 17, age: 0, duration: 1.65, count: 30 }]
      : [];
  return { coinArcs, confetti };
}

/** Advances active Xì Dách flight, coin arc, and confetti timers with clamped delta time. */
export function tickXiDachAnim(a: XiDachAnimState, dtRaw: number): void {
  const dt = Math.min(dtRaw, 0.08);
  const lists: { age: number; duration: number }[][] = [a.flights, a.coinArcs, a.confetti];
  for (const list of lists) if (list.length) advanceTimedList(list, dt);
}

/** Returns true while any Xì Dách card flight or VFX queue still has active entries. */
export const isXiDachMoving = (a: XiDachAnimState): boolean =>
  a.flights.length > 0 || a.coinArcs.length > 0 || a.confetti.length > 0;

function syncDeal(ctx: XiDachSyncCtx, prev: XiDachSnap, next: XiDachSnap): boolean {
  const entered = next.phase === 'PLAYER_TURNS' && prev.phase !== 'PLAYER_TURNS';
  const open = entered || (next.dealNonce !== prev.dealNonce && !ctx.track.dealt);
  let dirty = false;
  if (open) {
    ctx.anim.flights = openDealFlights(ctx.slots);
    ctx.track.dealt = true;
    dirty = true;
  } else if (next.phase === 'PLAYER_TURNS' || next.phase === 'DEALER_TURN') {
    dirty = appendHits(ctx.slots, ctx.track.counts, ctx.anim.flights);
  }
  ctx.track.counts = xiDachCountsMap(ctx.slots);
  return dirty;
}

function queueFlips(ctx: XiDachSyncCtx): boolean {
  const flip = buildFlips(ctx.slots, ctx.track.visIds);
  if (flip.flights.length === 0) return false;
  ctx.anim.flights = [...ctx.anim.flights, ...flip.flights].slice(0, 32);
  ctx.onFlip(flip.hiddenIds, flip.ms);
  return true;
}

function syncEnd(ctx: XiDachSyncCtx, prev: XiDachSnap, next: XiDachSnap): boolean {
  const revDiff = next.revealNonce !== prev.revealNonce;
  const toRev = next.phase === 'REVEALED' && (prev.phase !== 'REVEALED' || revDiff);
  let dirty = toRev ? queueFlips(ctx) : false;
  const settle = toRev || revDiff || (next.phase === 'GAME_OVER' && prev.phase !== 'GAME_OVER');
  if (settle && (!ctx.track.settled || revDiff)) {
    Object.assign(ctx.anim, buildVfx(ctx.slots, next.phase, next.revealNonce));
    ctx.track.settled = true;
    dirty = true;
  }
  if (!isXiDachEndPhase(next.phase)) ctx.track.visIds = xiDachVisIds(ctx.slots);
  return dirty;
}

/** Diffs previous and next Xì Dách snapshots and queues deal, hit, flip, or settlement animations. */
export function syncXiDachEvents(ctx: XiDachSyncCtx, prev: XiDachSnap, next: XiDachSnap): boolean {
  if (next.phase === 'BETTING' && prev.phase !== 'BETTING') {
    ctx.anim.flights = [];
    ctx.track.counts.clear();
    ctx.track.visIds.clear();
    Object.assign(ctx.track, { dealt: false, settled: false });
    ctx.onFlip([], 0);
    return true;
  }
  const diff = next.phase !== prev.phase || next.dealNonce !== prev.dealNonce;
  const dealDirty = diff || next.countsKey !== prev.countsKey ? syncDeal(ctx, prev, next) : false;
  return syncEnd(ctx, prev, next) || dealDirty;
}
