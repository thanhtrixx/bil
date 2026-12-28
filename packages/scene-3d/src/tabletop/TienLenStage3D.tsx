import { OrbitControls } from '@react-three/drei';
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react';
import { QUALITY_PRESETS, type QualityTier } from '../quality/qualityConfig';
import {
  AnimatedCardFlights3D,
  type CardFlightItem,
  type CardInstancePose,
  InstancedCardBatch3D,
  InstancedOpponentFans3D,
  type OpponentCardFanSpec,
} from './Card3D';
import {
  CARD_THICKNESS,
  computeOpponentFanPoses,
  computeSeatArcAnchors,
  type SeatArcAnchor,
} from './cardMotion';
import {
  type CardRankKey,
  type CardSuitKey,
  createStandardCardAtlas,
  formatStandardCardFaceKey,
} from './cardTextures';
import { DirectionRing3D } from './DirectionRing3D';
import { ResponsiveTableCameraRig, type TableCameraShakeState } from './ResponsiveTableCameraRig';
import { type TabletopPerfStats, TabletopStage } from './TabletopStage';
import { TabletopSurface } from './TabletopSurface';
import {
  type TabletopBurstRingSpec,
  type TabletopConfettiSpec,
  TabletopVfx,
  type TabletopVfxSnapshot,
} from './TabletopVfx';
import { advanceTimedList } from './tabletopInstanceUtils';
import { TabletopLightingRig } from './tabletopLighting';

const TL_CAM_POS: [number, number, number] = [0, 8.6, 7.5];
const TL_CAM_TARGET: [number, number, number] = [0, 0.05, 0.3];
const TL_PORTRAIT_TARGET: [number, number, number] = [0, 0.05, 0.25];
const TL_FOV = 39;
const TL_SURFACE_Y = 0;
const TL_CARD_Y = TL_SURFACE_Y + CARD_THICKNESS * 0.5 + 0.014;
const TL_SEAT_RX = 3.35;
const TL_SEAT_RZ = 2.25;
const TL_TRICK_Z = 0.06;
const TL_TRICK_SCALE = 1.12;
const TL_MAX_OPP_CARDS = 13;

const OPP_FAN_STYLE = {
  passed: { push: 1.12, yBoost: 0, spread: 0.88, arcDepth: 0.1, scale: 0.86 },
  active: { push: 1, yBoost: 0.025, spread: 1.56, arcDepth: 0.24, scale: 1 },
  idle: { push: 1, yBoost: 0, spread: 1.42, arcDepth: 0.24, scale: 1 },
} as const;

/** Playing card reference displayed on the center trick fan of the Tiến Lên 3D stage. */
export interface TienLenStageCardRef {
  id: string;
  suit: CardSuitKey;
  rank: CardRankKey;
}

/** Seat state used to place opponent card fans, active turn ring indicator, and pass recoil. */
export interface TienLenStageSeat {
  id: string;
  name: string;
  handCount: number;
  isActive: boolean;
  isLocal: boolean;
  isPassed: boolean;
}

/** Props for the 3D Tiến Lên card table stage with trick fan, opponent fans, turn ring, slam flights, and bomb-cut VFX. */
export interface TienLenStage3DProps {
  quality: QualityTier;
  seats: readonly TienLenStageSeat[];
  trickCards: readonly TienLenStageCardRef[];
  trickOwnerId: string | null;
  playNonce?: number;
  bombCutNonce?: number;
  wonNonce?: number;
  paused?: boolean;
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
}

interface TienLenAnimRefState {
  flights: CardFlightItem[];
  burstRings: TabletopBurstRingSpec[];
  confetti: TabletopConfettiSpec[];
}

function buildTienLenSeatMap(seats: readonly TienLenStageSeat[]): Map<string, SeatArcAnchor> {
  const map = new Map<string, SeatArcAnchor>();
  if (seats.length === 0) return map;
  const localIdx = seats.findIndex((seat) => seat.isLocal);
  const start = Math.max(localIdx, 0);
  const anchors = computeSeatArcAnchors(seats.length, TL_SEAT_RX, TL_SEAT_RZ, 0);
  for (let i = 0; i < seats.length; i++) {
    const seat = seats[(start + i) % seats.length];
    const anchor = anchors[i];
    if (seat && anchor) map.set(seat.id, anchor);
  }
  return map;
}

function findTienLenActiveRingAngle(
  seats: readonly TienLenStageSeat[],
  seatMap: ReadonlyMap<string, SeatArcAnchor>,
): number | null {
  const activeSeat = seats.find((seat) => seat.isActive);
  const anchor = activeSeat ? seatMap.get(activeSeat.id) : undefined;
  // DirectionRing3D maps angle via (cos, sin), whereas SeatArcAnchor uses (sin, cos).
  return anchor ? Math.atan2(anchor.position[2], anchor.position[0]) : null;
}

function buildTienLenSeatFan(seat: TienLenStageSeat, anchor: SeatArcAnchor): OpponentCardFanSpec {
  const s = seat.isPassed
    ? OPP_FAN_STYLE.passed
    : seat.isActive
      ? OPP_FAN_STYLE.active
      : OPP_FAN_STYLE.idle;
  const pos: [number, number, number] = [
    anchor.position[0] * s.push,
    TL_CARD_Y + s.yBoost,
    anchor.position[2] * s.push,
  ];
  const poses = computeOpponentFanPoses(
    Math.min(seat.handCount, TL_MAX_OPP_CARDS),
    pos,
    anchor.yaw,
    s.spread,
    s.arcDepth,
  ).map((pose) => ({ position: pose.position, rotation: pose.rotation, scale: s.scale }));
  return { id: seat.id, poses };
}

function computeTienLenOpponentFans(
  seats: readonly TienLenStageSeat[],
  seatMap: ReadonlyMap<string, SeatArcAnchor>,
): OpponentCardFanSpec[] {
  return seats.flatMap((seat) => {
    const anchor = !seat.isLocal && seat.handCount > 0 ? seatMap.get(seat.id) : undefined;
    return anchor ? [buildTienLenSeatFan(seat, anchor)] : [];
  });
}

function computeTienLenTrickPoses(trickCards: readonly TienLenStageCardRef[]): CardInstancePose[] {
  const count = trickCards.length;
  if (count === 0) return [];
  const stepX = count > 1 ? Math.min(0.56, 3.2 / (count - 1)) : 0;
  const poses: CardInstancePose[] = [];

  for (let i = 0; i < count; i++) {
    const card = trickCards[i];
    if (!card) continue;
    const u = count === 1 ? 0 : i / (count - 1) - 0.5;
    poses.push({
      id: card.id,
      faceKey: formatStandardCardFaceKey(card.suit, card.rank),
      position: [(i - (count - 1) * 0.5) * stepX, TL_CARD_Y + i * 0.004, TL_TRICK_Z + u * u * 0.34],
      rotation: [0, -u * 0.22 + ((i % 3) - 1) * 0.015, 0],
      scale: TL_TRICK_SCALE,
    });
  }
  return poses;
}

function enqueueTienLenPlayFlights(anim: TienLenAnimRefState, latest: TienLenLatestRefs): boolean {
  if (latest.trickCards.length === 0) return false;
  const ownerSeat = latest.seats.find((s) => s.id === latest.trickOwnerId);
  const anchor = latest.trickOwnerId ? latest.seatMap.get(latest.trickOwnerId) : undefined;
  const fromPos: [number, number, number] = anchor
    ? [anchor.position[0], TL_CARD_Y + 0.14, anchor.position[2]]
    : [0, TL_CARD_Y + 0.14, TL_SEAT_RZ];
  const startRot: [number, number, number] = [
    0,
    anchor?.yaw ?? 0,
    ownerSeat?.isLocal ? 0 : Math.PI,
  ];
  latest.trickCards.forEach((card, i) => {
    const target = latest.trickPoses[i];
    if (!target) return;
    anim.flights.push({
      from: fromPos,
      to: [target.position[0], target.position[1] + 0.006, target.position[2]],
      faceKey: formatStandardCardFaceKey(card.suit, card.rank),
      age: -i * 0.04,
      duration: 0.34,
      arcHeight: 0.72,
      startRot,
      targetRot: target.rotation,
      faceDown: false,
    });
  });
  return true;
}

function advanceTienLenTimers(anim: TienLenAnimRefState, deltaSec: number): void {
  const dt = Math.min(deltaSec, 0.08);
  advanceTimedList(anim.flights, dt);
  advanceTimedList(anim.burstRings, dt);
  advanceTimedList(anim.confetti, dt);
}

function hasTienLenActiveMotion(anim: TienLenAnimRefState, shake: TableCameraShakeState): boolean {
  return (
    anim.flights.length > 0 ||
    anim.burstRings.length > 0 ||
    anim.confetti.length > 0 ||
    (shake.duration > 0 && shake.age < shake.duration)
  );
}

function pushTienLenBurst(
  anim: TienLenAnimRefState,
  color: string,
  seed: number,
  count: number,
  ringDur: number,
  confettiDur: number,
): void {
  const pos: [number, number, number] = [0, TL_SURFACE_Y, TL_TRICK_Z];
  anim.burstRings.push({ position: pos, color, age: 0, duration: ringDur });
  anim.confetti.push({
    origin: [0, TL_SURFACE_Y + 0.32, TL_TRICK_Z],
    seed,
    age: 0,
    duration: confettiDur,
    count,
  });
}

interface TienLenLatestRefs {
  seats: readonly TienLenStageSeat[];
  seatMap: ReadonlyMap<string, SeatArcAnchor>;
  trickCards: readonly TienLenStageCardRef[];
  trickPoses: readonly CardInstancePose[];
  trickOwnerId: string | null;
}

function TienLenSceneContent(props: {
  quality: QualityTier;
  opponentFans: readonly OpponentCardFanSpec[];
  trickPoses: readonly CardInstancePose[];
  activeSeatAngleRad: number | null;
  animRef: MutableRefObject<TienLenAnimRefState>;
  shakeRef: MutableRefObject<TableCameraShakeState>;
}) {
  const preset = QUALITY_PRESETS[props.quality];
  const atlas = useMemo(() => createStandardCardAtlas(), []);
  const [maxDistance, setMaxDistance] = useState(16);
  useEffect(() => () => atlas.dispose(), [atlas]);

  return (
    <>
      <TabletopLightingRig
        shadows={preset.shadows}
        shadowMapSize={preset.shadowMapSize}
        theme="emerald"
        enableIbl={preset.enableIbl}
        enableAtmosphere={preset.enableAtmosphere}
        shadowExtent={6.8}
      />
      <TabletopSurface
        width={8.8}
        depth={6.8}
        surfaceY={TL_SURFACE_Y}
        feltColor="#0b4a33"
        brassTrim
      />
      <DirectionRing3D
        radius={TL_SEAT_RZ}
        color="#34d399"
        direction={1}
        activeSeatAngleRad={props.activeSeatAngleRad}
        surfaceY={TL_SURFACE_Y + 0.022}
        pulseIntensity={0.85}
        speed={0.55}
      />
      <InstancedOpponentFans3D
        fans={props.opponentFans}
        atlas={atlas}
        backTheme="bil-classic"
        maxCards={96}
      />
      <InstancedCardBatch3D
        cards={props.trickPoses}
        atlas={atlas}
        backTheme="bil-classic"
        maxInstances={52}
      />
      <AnimatedCardFlights3D
        getFlights={() => props.animRef.current.flights}
        atlas={atlas}
        backTheme="bil-classic"
        maxFlights={24}
      />
      <TabletopVfx
        enabled={preset.enableParticles}
        surfaceY={TL_SURFACE_Y + 0.025}
        getVfxState={(): TabletopVfxSnapshot => ({
          coinArcs: [],
          burstRings: props.animRef.current.burstRings,
          confetti: props.animRef.current.confetti,
        })}
      />
      <ResponsiveTableCameraRig
        basePosition={TL_CAM_POS}
        baseTarget={TL_CAM_TARGET}
        portraitTarget={TL_PORTRAIT_TARGET}
        fov={TL_FOV}
        fitHalfWidth={4.4}
        minMaxDistance={16}
        shakeRef={props.shakeRef}
        onMaxDistanceChange={setMaxDistance}
      />
      <OrbitControls
        makeDefault
        target={TL_CAM_TARGET}
        enableDamping
        dampingFactor={0.08}
        minDistance={5.0}
        maxDistance={maxDistance}
        minPolarAngle={0.34}
        maxPolarAngle={Math.PI / 2.28}
      />
    </>
  );
}

/** 3D Tiến Lên tabletop stage featuring emerald baize felt, turn ring, opponent hand fans, trick arc, slam flights, and bomb-cut VFX. */
export function TienLenStage3D({
  quality,
  seats,
  trickCards,
  trickOwnerId,
  playNonce = 0,
  bombCutNonce = 0,
  wonNonce = 0,
  paused = false,
  statsGetterRef,
}: TienLenStage3DProps) {
  const animRef = useRef<TienLenAnimRefState>({ flights: [], burstRings: [], confetti: [] });
  const shakeRef = useRef<TableCameraShakeState>({ age: 0, duration: 0, intensity: 0 });
  const requestRenderRef = useRef<() => void>(() => undefined);
  const prevNoncesRef = useRef({ play: playNonce, bomb: bombCutNonce, won: wonNonce });

  const seatMap = useMemo(() => buildTienLenSeatMap(seats), [seats]);
  const opponentFans = useMemo(() => computeTienLenOpponentFans(seats, seatMap), [seats, seatMap]);
  const trickPoses = useMemo(() => computeTienLenTrickPoses(trickCards), [trickCards]);
  const activeSeatAngleRad = useMemo(
    () => findTienLenActiveRingAngle(seats, seatMap),
    [seats, seatMap],
  );
  const latestRef = useRef<TienLenLatestRefs>({
    seats,
    seatMap,
    trickCards,
    trickPoses,
    trickOwnerId,
  });
  latestRef.current = { seats, seatMap, trickCards, trickPoses, trickOwnerId };

  useEffect(() => {
    const prev = prevNoncesRef.current;
    let dirty = false;
    if (playNonce !== prev.play) {
      prev.play = playNonce;
      dirty = enqueueTienLenPlayFlights(animRef.current, latestRef.current) || dirty;
    }
    if (bombCutNonce !== prev.bomb) {
      prev.bomb = bombCutNonce;
      shakeRef.current = { age: 0, duration: 0.42, intensity: 0.24 };
      pushTienLenBurst(animRef.current, '#ef4444', bombCutNonce * 53 + 7, 36, 0.78, 1.45);
      dirty = true;
    }
    if (wonNonce !== prev.won) {
      prev.won = wonNonce;
      pushTienLenBurst(animRef.current, '#facc15', wonNonce * 97 + 19, 52, 1.05, 1.85);
      dirty = true;
    }
    if (dirty) requestRenderRef.current();
  }, [playNonce, bombCutNonce, wonNonce]);

  const seatKey = seats
    .map((s) => `${s.id}:${s.handCount}:${+s.isActive}:${+s.isPassed}`)
    .join('|');
  const trickKey = trickCards.map((c) => c.id).join('|');
  const invalidateDeps = useMemo(
    () => [quality, seatKey, trickKey, trickOwnerId ?? ''],
    [quality, seatKey, trickKey, trickOwnerId],
  );

  return (
    <TabletopStage
      quality={quality}
      camera={{ position: TL_CAM_POS, fov: TL_FOV, near: 0.5, far: 80 }}
      paused={paused}
      touchAction="none"
      toneMappingExposure={1.0}
      hasActiveMotion={() => hasTienLenActiveMotion(animRef.current, shakeRef.current)}
      onTick={(delta) => advanceTienLenTimers(animRef.current, delta)}
      invalidateDeps={invalidateDeps}
      statsGetterRef={statsGetterRef}
      requestRenderRef={requestRenderRef}
      vignetteBackground="radial-gradient(ellipse at 50% 45%, rgba(167, 243, 208, 0.05) 0%, rgba(8, 20, 15, 0) 58%, rgba(4, 14, 10, 0.42) 100%)"
    >
      <TienLenSceneContent
        quality={quality}
        opponentFans={opponentFans}
        trickPoses={trickPoses}
        activeSeatAngleRad={activeSeatAngleRad}
        animRef={animRef}
        shakeRef={shakeRef}
      />
    </TabletopStage>
  );
}
