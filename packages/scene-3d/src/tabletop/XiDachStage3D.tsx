import { clamp } from '@bil/shared';
import { OrbitControls } from '@react-three/drei';
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react';
import { QUALITY_PRESETS, type QualityTier } from '../quality/qualityConfig';
import {
  AnimatedCardFlights3D,
  type CardFlightItem,
  type CardInstancePose,
  InstancedCardBatch3D,
  InstancedCardDeck3D,
} from './Card3D';
import { ChipStack3D, type ChipStackEntry } from './ChipStack3D';
import { CARD_THICKNESS } from './cardMotion';
import {
  type CardRankKey,
  type CardSuitKey,
  createStandardCardAtlas,
  formatStandardCardFaceKey,
} from './cardTextures';
import { DirectionRing3D } from './DirectionRing3D';
import { ResponsiveTableCameraRig } from './ResponsiveTableCameraRig';
import { type TabletopPerfStats, TabletopStage } from './TabletopStage';
import { TabletopSurface } from './TabletopSurface';
import { type TabletopCoinArcSpec, type TabletopConfettiSpec, TabletopVfx } from './TabletopVfx';
import { advanceTimedList } from './tabletopInstanceUtils';
import { TabletopLightingRig } from './tabletopLighting';

type Vec3 = readonly [number, number, number];
type Phase = 'BETTING' | 'PLAYER_TURNS' | 'DEALER_TURN' | 'REVEALED' | 'GAME_OVER';
type SeatSlot = { seat: XiDachStageSeat; pos: Vec3; yaw: number; ringAngle: number };
type Snap = { phase: Phase; dealNonce: number; revealNonce: number; countsKey: string };
type Anim = {
  flights: CardFlightItem[];
  coinArcs: TabletopCoinArcSpec[];
  confetti: TabletopConfettiSpec[];
};
type Track = { counts: Map<string, number>; visIds: Set<string>; dealt: boolean; settled: boolean };
type FlipCb = (ids: string[], ms: number) => void;
type SyncCtx = { anim: Anim; slots: readonly SeatSlot[]; track: Track; onFlip: FlipCb };

const EMPTY_IDS: ReadonlySet<string> = new Set();
const CAM_POS: [number, number, number] = [0, 9.2, 8.0];
const CAM_TARGET: [number, number, number] = [0, 0.05, 0.25];
const CARD_DIMS = { width: 0.6048, height: 0.84, thickness: CARD_THICKNESS };
const DEALER_COIN: Vec3 = [0, 0.15, -1.85];
const SHOE_POS: Vec3 = [1.95, 0, -1.95];
const SHOE_ROT: Vec3 = [0, -0.18, Math.PI];
const VIGNETTE =
  'radial-gradient(ellipse at 50% 45%, rgba(254,215,130,0.06) 0%, rgba(25,8,7,0) 58%, rgba(18,4,4,0.42) 100%)';

/** Reference to a standard playing card rendered in a Xì Dách seat hand. */
export interface XiDachStageCardRef {
  id: string;
  suit: CardSuitKey;
  rank: CardRankKey;
}

/** Single dealer or bettor seat state consumed by the 3D Xì Dách stage. */
export interface XiDachStageSeat {
  id: string;
  isDealer: boolean;
  isLocal: boolean;
  isActive: boolean;
  betAmount: number;
  handCount: number;
  visibleCards?: readonly XiDachStageCardRef[];
  settlementDelta?: number;
}

/** Props for the festive 3D Xì Dách (Vietnamese Blackjack) card table stage. */
export interface XiDachStage3DProps {
  quality: QualityTier;
  phase: Phase;
  seats: readonly XiDachStageSeat[];
  deckRemaining?: number;
  dealNonce?: number;
  revealNonce?: number;
  paused?: boolean;
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
}

const cardCount = (s: XiDachStageSeat) => s.visibleCards?.length ?? Math.max(0, s.handCount);
const countsMap = (sl: readonly SeatSlot[]) =>
  new Map(sl.map((s) => [s.seat.id, cardCount(s.seat)]));
const visIds = (sl: readonly SeatSlot[]) =>
  new Set(sl.filter((s) => s.seat.visibleCards?.length).map((s) => s.seat.id));
const faceKey = (r?: XiDachStageCardRef) =>
  r ? formatStandardCardFaceKey(r.suit, r.rank) : 'spades:A';
const isEnd = (p: Phase) => p === 'REVEALED' || p === 'GAME_OVER';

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

function buildSlots(seats: readonly XiDachStageSeat[]): SeatSlot[] {
  const out: SeatSlot[] = [];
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

function cardPose(s: SeatSlot, i: number, total: number): { pos: Vec3; yaw: number } {
  const u = total <= 1 ? 0 : i - (total - 1) * 0.5;
  const [lx, lz] = [u * (total > 4 ? 0.31 : 0.36), u * u * 0.025];
  const [c, sn] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  const x = s.pos[0] + lx * c + lz * sn;
  const z = s.pos[2] - lx * sn + lz * c;
  return { pos: [x, CARD_THICKNESS * (0.5 + i * 1.08), z], yaw: s.yaw - u * 0.045 };
}

function seatCardPoses(s: SeatSlot, hidden: ReadonlySet<string>): CardInstancePose[] {
  const total = cardCount(s.seat);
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

const buildHandCards = (slots: readonly SeatSlot[], hidden: ReadonlySet<string>) =>
  slots.flatMap((s) => seatCardPoses(s, hidden));

const buildChips = (slots: readonly SeatSlot[]): ChipStackEntry[] =>
  slots
    .filter((s) => !s.seat.isDealer && s.seat.betAmount > 0)
    .map((s) => {
      const k = 1 - 0.78 / (Math.hypot(s.pos[0], s.pos[2]) || 1);
      return { id: s.seat.id, position: [s.pos[0] * k, 0, s.pos[2] * k], amount: s.seat.betAmount };
    });

function pushDeal(s: SeatSlot, idx: number, total: number, delay: number, out: CardFlightItem[]) {
  if (out.length >= 32) return;
  const p = cardPose(s, idx, total);
  const ref = s.seat.visibleCards?.[idx];
  out.push({
    from: [SHOE_POS[0], 0.2, SHOE_POS[2]],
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

const openDealFlights = (slots: readonly SeatSlot[]): CardFlightItem[] => {
  const out: CardFlightItem[] = [];
  for (const r of [0, 1])
    for (const s of slots)
      if (r < Math.min(2, s.seat.handCount || 2))
        pushDeal(s, r, Math.max(s.seat.handCount, 2), out.length, out);
  return out;
};

function appendHits(
  slots: readonly SeatSlot[],
  prev: ReadonlyMap<string, number>,
  out: CardFlightItem[],
) {
  let added = 0;
  for (const s of slots) {
    const cur = cardCount(s.seat);
    for (let i = prev.get(s.seat.id) ?? 0; i < cur; i++) pushDeal(s, i, cur, added++, out);
  }
  return added > 0;
}

function buildFlips(slots: readonly SeatSlot[], prevVis: ReadonlySet<string>) {
  const flights: CardFlightItem[] = [];
  const hiddenIds: string[] = [];
  for (const s of slots) {
    if (prevVis.has(s.seat.id)) continue;
    const vis = s.seat.visibleCards ?? [];
    for (let i = 0; i < vis.length && flights.length < 32; i++) {
      const ref = vis[i]!;
      const p = cardPose(s, i, vis.length);
      const pos: Vec3 = [p.pos[0], p.pos[1] + 0.004, p.pos[2]];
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

function coinArc(s: SeatSlot): TabletopCoinArcSpec | null {
  const d = s.seat.isDealer ? 0 : (s.seat.settlementDelta ?? 0);
  if (d === 0) return null;
  const pt: Vec3 = [s.pos[0], 0.14, s.pos[2]];
  const count = clamp(Math.round(Math.abs(d) / 50), 4, 8);
  const [from, to, arcHeight]: [Vec3, Vec3, number] =
    d > 0 ? [DEALER_COIN, pt, 1.35] : [pt, DEALER_COIN, 1.2];
  return { from, to, count, age: 0, duration: d > 0 ? 0.92 : 0.85, arcHeight };
}

function buildVfx(slots: readonly SeatSlot[], phase: Phase, seed: number) {
  const coinArcs = slots.map(coinArc).filter((x): x is TabletopCoinArcSpec => x !== null);
  const bigWin = slots.some((s) => !s.seat.isDealer && (s.seat.settlementDelta ?? 0) >= 100);
  const confetti: TabletopConfettiSpec[] =
    phase === 'GAME_OVER' || bigWin
      ? [{ origin: [0, 0.35, 0], seed: seed * 53 + 17, age: 0, duration: 1.65, count: 30 }]
      : [];
  return { coinArcs, confetti };
}

function tickAnim(a: Anim, dtRaw: number): void {
  const dt = Math.min(dtRaw, 0.08);
  const lists: { age: number; duration: number }[][] = [a.flights, a.coinArcs, a.confetti];
  for (const list of lists) if (list.length) advanceTimedList(list, dt);
}

const isMoving = (a: Anim) =>
  a.flights.length > 0 || a.coinArcs.length > 0 || a.confetti.length > 0;

function syncDeal(ctx: SyncCtx, prev: Snap, next: Snap): boolean {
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
  ctx.track.counts = countsMap(ctx.slots);
  return dirty;
}

function queueFlips(ctx: SyncCtx): boolean {
  const flip = buildFlips(ctx.slots, ctx.track.visIds);
  if (flip.flights.length === 0) return false;
  ctx.anim.flights = [...ctx.anim.flights, ...flip.flights].slice(0, 32);
  ctx.onFlip(flip.hiddenIds, flip.ms);
  return true;
}

function syncEnd(ctx: SyncCtx, prev: Snap, next: Snap): boolean {
  const revDiff = next.revealNonce !== prev.revealNonce;
  const toRev = next.phase === 'REVEALED' && (prev.phase !== 'REVEALED' || revDiff);
  let dirty = toRev ? queueFlips(ctx) : false;
  const settle = toRev || revDiff || (next.phase === 'GAME_OVER' && prev.phase !== 'GAME_OVER');
  if (settle && (!ctx.track.settled || revDiff)) {
    Object.assign(ctx.anim, buildVfx(ctx.slots, next.phase, next.revealNonce));
    ctx.track.settled = true;
    dirty = true;
  }
  if (!isEnd(next.phase)) ctx.track.visIds = visIds(ctx.slots);
  return dirty;
}

function syncEvents(ctx: SyncCtx, prev: Snap, next: Snap): boolean {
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

function XiDachSceneContent({
  stage,
  slots,
  hiddenIds,
  animRef,
}: {
  stage: XiDachStage3DProps;
  slots: readonly SeatSlot[];
  hiddenIds: ReadonlySet<string>;
  animRef: MutableRefObject<Anim>;
}) {
  const preset = QUALITY_PRESETS[stage.quality];
  const atlas = useMemo(() => createStandardCardAtlas(), []);
  const [maxDist, setMaxDist] = useState(17);
  useEffect(() => () => atlas.dispose(), [atlas]);
  const cards = useMemo(() => buildHandCards(slots, hiddenIds), [slots, hiddenIds]);
  const chips = useMemo(() => buildChips(slots), [slots]);
  const isTurn = stage.phase === 'PLAYER_TURNS' || stage.phase === 'DEALER_TURN';
  const active = isTurn ? (slots.find((s) => s.seat.isActive)?.ringAngle ?? null) : null;
  const cardBase = { atlas, backTheme: 'tet-crimson' as const, ...CARD_DIMS };
  const deck = stage.deckRemaining ?? 52;
  const rig = { ...preset, shadowExtent: 7.5, theme: 'crimson' as const };
  const vfx = () => ({
    coinArcs: animRef.current.coinArcs,
    burstRings: [],
    confetti: animRef.current.confetti,
  });
  return (
    <>
      <TabletopLightingRig {...rig} />
      <TabletopSurface width={9.2} depth={7} feltColor="#7a1b17" brassTrim />
      <DirectionRing3D radius={1.24} color="#fbbf24" activeSeatAngleRad={active} />
      <InstancedCardDeck3D count={deck} position={SHOE_POS} yaw={-0.18} {...cardBase} />
      <ChipStack3D stacks={chips} />
      <InstancedCardBatch3D cards={cards} maxInstances={64} {...cardBase} />
      <AnimatedCardFlights3D getFlights={() => animRef.current.flights} {...cardBase} />
      <TabletopVfx
        enabled={preset.enableParticles}
        surfaceY={0.04}
        maxCoins={56}
        getVfxState={vfx}
      />
      <ResponsiveTableCameraRig
        basePosition={CAM_POS}
        baseTarget={CAM_TARGET}
        portraitTarget={CAM_TARGET}
        fov={39}
        fitHalfWidth={4.6}
        minMaxDistance={17}
        onMaxDistanceChange={setMaxDist}
      />
      <OrbitControls
        makeDefault
        target={CAM_TARGET}
        enableDamping
        minDistance={5.6}
        maxDistance={maxDist}
        minPolarAngle={0.32}
        maxPolarAngle={Math.PI / 2.25}
      />
    </>
  );
}

function useXiDachHiddenIds(renderRef: MutableRefObject<() => void>) {
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(EMPTY_IDS);
  const timerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
  const onFlip: FlipCb = (ids, ms) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = ids.length
      ? window.setTimeout(() => {
          timerRef.current = null;
          setHiddenIds(EMPTY_IDS);
          renderRef.current();
        }, ms)
      : null;
    setHiddenIds(ids.length ? new Set(ids) : EMPTY_IDS);
  };
  return { hiddenIds, onFlip };
}

/** Festive 3D Xì Dách card table with dealer shoe, arc-seated fanned hands, chip stacks, flip reveal wave, and settlement coin VFX. */
export function XiDachStage3D(p: XiDachStage3DProps) {
  const { quality, phase, seats, deckRemaining = 52, dealNonce = 0, revealNonce = 0 } = p;
  const countsKey = seats.map((s) => `${s.id}:${cardCount(s)}`).join('|');
  const animRef = useRef<Anim>({ flights: [], coinArcs: [], confetti: [] });
  const renderRef = useRef<() => void>(() => undefined);
  const prevRef = useRef<Snap>({ phase, dealNonce, revealNonce, countsKey });
  const slots = useMemo(() => buildSlots(seats), [seats]);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const trackRef = useRef<Track>({
    counts: countsMap(slots),
    visIds: visIds(slots),
    dealt: phase !== 'BETTING',
    settled: isEnd(phase),
  });
  const { hiddenIds, onFlip } = useXiDachHiddenIds(renderRef);
  const onFlipRef = useRef(onFlip);
  onFlipRef.current = onFlip;

  useEffect(() => {
    const next: Snap = { phase, dealNonce, revealNonce, countsKey };
    const ctx: SyncCtx = {
      anim: animRef.current,
      slots: slotsRef.current,
      track: trackRef.current,
      onFlip: (ids, ms) => onFlipRef.current(ids, ms),
    };
    const dirty = syncEvents(ctx, prevRef.current, next);
    prevRef.current = next;
    if (dirty) renderRef.current();
  }, [phase, dealNonce, revealNonce, countsKey]);

  const invDeps = useMemo(
    () => [quality, phase, deckRemaining, dealNonce, revealNonce, seats, hiddenIds],
    [quality, phase, deckRemaining, dealNonce, revealNonce, seats, hiddenIds],
  );
  const cam = useMemo(() => ({ position: CAM_POS, fov: 39 }), []);
  return (
    <TabletopStage
      quality={quality}
      camera={cam}
      paused={p.paused}
      hasActiveMotion={() => isMoving(animRef.current)}
      onTick={(dt) => tickAnim(animRef.current, dt)}
      invalidateDeps={invDeps}
      statsGetterRef={p.statsGetterRef}
      requestRenderRef={renderRef}
      vignetteBackground={VIGNETTE}
    >
      <XiDachSceneContent stage={p} slots={slots} hiddenIds={hiddenIds} animRef={animRef} />
    </TabletopStage>
  );
}
