import { OrbitControls } from '@react-three/drei';
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react';
import { QUALITY_PRESETS, type QualityTier } from '../quality/qualityConfig';
import {
  buildXiDachChips,
  buildXiDachHandCards,
  buildXiDachSlots,
  isXiDachEndPhase,
  isXiDachMoving,
  syncXiDachEvents,
  tickXiDachAnim,
  XI_DACH_SHOE_POS,
  type XiDachAnimState,
  type XiDachFlipCb,
  type XiDachPhase,
  type XiDachSeatSlot,
  type XiDachSnap,
  type XiDachSyncCtx,
  type XiDachTrackState,
  xiDachCardCount,
  xiDachCountsMap,
  xiDachVisIds,
} from './_internal/xiDachStageMath';
import type { CardRankKey, CardSuitKey } from './cardTextures';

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

import { AnimatedCardFlights3D, InstancedCardBatch3D, InstancedCardDeck3D } from './Card3D';
import { ChipStack3D } from './ChipStack3D';
import { CARD_THICKNESS } from './cardMotion';
import { createStandardCardAtlas } from './cardTextures';
import { DirectionRing3D } from './DirectionRing3D';
import { ResponsiveTableCameraRig } from './ResponsiveTableCameraRig';
import { type TabletopPerfStats, TabletopStage } from './TabletopStage';
import { TabletopSurface } from './TabletopSurface';
import { TabletopVfx } from './TabletopVfx';
import { TabletopLightingRig } from './tabletopLighting';

const EMPTY_IDS: ReadonlySet<string> = new Set();
const CAM_POS: [number, number, number] = [0, 9.2, 8.0];
const CAM_TARGET: [number, number, number] = [0, 0.05, 0.25];
const CARD_DIMS = { width: 0.6048, height: 0.84, thickness: CARD_THICKNESS };
const VIGNETTE =
  'radial-gradient(ellipse at 50% 45%, rgba(254,215,130,0.06) 0%, rgba(25,8,7,0) 58%, rgba(18,4,4,0.42) 100%)';

/** Props for the festive 3D Xì Dách (Vietnamese Blackjack) card table stage. */
export interface XiDachStage3DProps {
  quality: QualityTier;
  phase: XiDachPhase;
  seats: readonly XiDachStageSeat[];
  deckRemaining?: number;
  dealNonce?: number;
  revealNonce?: number;
  paused?: boolean;
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
}

function XiDachSceneContent({
  stage,
  slots,
  hiddenIds,
  animRef,
}: {
  stage: XiDachStage3DProps;
  slots: readonly XiDachSeatSlot[];
  hiddenIds: ReadonlySet<string>;
  animRef: MutableRefObject<XiDachAnimState>;
}) {
  const preset = QUALITY_PRESETS[stage.quality];
  const atlas = useMemo(() => createStandardCardAtlas(), []);
  const [maxDist, setMaxDist] = useState(17);
  useEffect(() => () => atlas.dispose(), [atlas]);
  const cards = useMemo(() => buildXiDachHandCards(slots, hiddenIds), [slots, hiddenIds]);
  const chips = useMemo(() => buildXiDachChips(slots), [slots]);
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
      <InstancedCardDeck3D count={deck} position={XI_DACH_SHOE_POS} yaw={-0.18} {...cardBase} />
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
  const onFlip: XiDachFlipCb = (ids, ms) => {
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
  const countsKey = seats.map((s) => `${s.id}:${xiDachCardCount(s)}`).join('|');
  const animRef = useRef<XiDachAnimState>({ flights: [], coinArcs: [], confetti: [] });
  const renderRef = useRef<() => void>(() => undefined);
  const prevRef = useRef<XiDachSnap>({ phase, dealNonce, revealNonce, countsKey });
  const slots = useMemo(() => buildXiDachSlots(seats), [seats]);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const trackRef = useRef<XiDachTrackState>({
    counts: xiDachCountsMap(slots),
    visIds: xiDachVisIds(slots),
    dealt: phase !== 'BETTING',
    settled: isXiDachEndPhase(phase),
  });
  const { hiddenIds, onFlip } = useXiDachHiddenIds(renderRef);
  const onFlipRef = useRef(onFlip);
  onFlipRef.current = onFlip;

  useEffect(() => {
    const next: XiDachSnap = { phase, dealNonce, revealNonce, countsKey };
    const ctx: XiDachSyncCtx = {
      anim: animRef.current,
      slots: slotsRef.current,
      track: trackRef.current,
      onFlip: (ids, ms) => onFlipRef.current(ids, ms),
    };
    const dirty = syncXiDachEvents(ctx, prevRef.current, next);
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
      hasActiveMotion={() => isXiDachMoving(animRef.current)}
      onTick={(dt) => tickXiDachAnim(animRef.current, dt)}
      invalidateDeps={invDeps}
      statsGetterRef={p.statsGetterRef}
      requestRenderRef={renderRef}
      vignetteBackground={VIGNETTE}
    >
      <XiDachSceneContent stage={p} slots={slots} hiddenIds={hiddenIds} animRef={animRef} />
    </TabletopStage>
  );
}
