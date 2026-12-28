import { OrbitControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { QUALITY_PRESETS, type QualityTier } from '../quality/qualityConfig';
import {
  buildUnoDiscardPoses,
  buildUnoOpponentFans,
  buildUnoSeatAnchors,
  isUnoAnimActive,
  syncUnoNonces,
  tickUnoAnim,
  UNO_COLOR_HEX,
  type UnoAnimState,
  type UnoSeatedAnchor,
} from './_internal/unoStageMath';
import type { UnoColorKey, UnoValueKey } from './cardTextures';

/** Minimal UNO card reference rendered onto the 3D discard pile and flight animations. */
export interface UnoStageCardRef {
  id: string;
  color: UnoColorKey;
  value: UnoValueKey;
}

/** Seat summary describing each player positioned around the 3D UNO table. */
export interface UnoStageSeat {
  id: string;
  name: string;
  handCount: number;
  isActive: boolean;
  isLocal: boolean;
  isUnoAlert: boolean;
}

import {
  AnimatedCardFlights3D,
  InstancedCardBatch3D,
  InstancedCardDeck3D,
  InstancedOpponentFans3D,
} from './Card3D';
import { createUnoCardAtlas } from './cardTextures';
import { DirectionRing3D } from './DirectionRing3D';
import { createTileGlowMaterial } from './glowShaders';
import { ResponsiveTableCameraRig, type TableCameraShakeState } from './ResponsiveTableCameraRig';
import { type TabletopPerfStats, TabletopStage } from './TabletopStage';
import { TabletopSurface } from './TabletopSurface';
import { TabletopVfx } from './TabletopVfx';
import { TabletopLightingRig } from './tabletopLighting';

const UNO_CAM_POS: [number, number, number] = [0, 8.8, 7.6];
const UNO_CAM_TARGET: [number, number, number] = [0, 0.05, 0.35];
const UNO_DRAW_POS: [number, number, number] = [-0.88, 0, -0.1];
const UNO_VIGNETTE =
  'radial-gradient(ellipse at 50% 45%, rgba(254,215,130,0.06) 0%, rgba(28,12,8,0) 58%, rgba(16,6,4,0.44) 100%)';

/** Props for the 3D UNO tabletop stage with direction ring, instanced piles, opponent fans, card flights, and VFX. */
export interface UnoStage3DProps {
  quality: QualityTier;
  seats: readonly UnoStageSeat[];
  drawPileCount: number;
  topDiscard: UnoStageCardRef | null;
  recentDiscards: readonly UnoStageCardRef[];
  activeColor: 'red' | 'yellow' | 'green' | 'blue';
  direction: 1 | -1;
  pendingDrawCount?: number;
  canDraw?: boolean;
  playNonce?: number;
  drawNonce?: number;
  burstNonce?: number;
  paused?: boolean;
  onClickDrawPile?: () => void;
  statsGetterRef?: MutableRefObject<() => TabletopPerfStats>;
}

function UnoFloorGlows(p: {
  drawActive: boolean;
  drawUrgent: boolean;
  seats: readonly UnoSeatedAnchor[];
}) {
  const alerts = useMemo(
    () => p.seats.filter((e) => !e.seat.isLocal && e.seat.isUnoAlert),
    [p.seats],
  );
  const res = useMemo(() => {
    const alertMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    return {
      drawGeo: new THREE.PlaneGeometry(1.04, 1.32),
      drawMat: createTileGlowMaterial('#fde047', 1.0),
      alertGeo: new THREE.RingGeometry(0.46, 0.62, 36),
      alertMat,
    };
  }, []);
  useEffect(() => {
    return () => {
      for (const item of Object.values(res)) item.dispose();
    };
  }, [res]);
  useFrame(({ clock }) => {
    if (p.drawActive) {
      res.drawMat.uniforms.uTime!.value = clock.elapsedTime;
      res.drawMat.uniforms.uColor!.value.set(p.drawUrgent ? '#f97316' : '#fde047');
      res.drawMat.uniforms.uIntensity!.value = p.drawUrgent ? 1.25 : 0.92;
    }
    if (alerts.length > 0) res.alertMat.opacity = 0.44 + Math.sin(clock.elapsedTime * 4.5) * 0.24;
  });
  const flat: [number, number, number] = [-Math.PI / 2, 0, 0];
  return (
    <group>
      {p.drawActive && (
        <mesh
          geometry={res.drawGeo}
          material={res.drawMat}
          position={[-0.88, 0.014, -0.1]}
          rotation={flat}
          renderOrder={1}
        />
      )}
      {alerts.map(({ seat, anchor }) => (
        <mesh
          key={seat.id}
          geometry={res.alertGeo}
          material={res.alertMat}
          position={[anchor.position[0], 0.016, anchor.position[2]]}
          rotation={flat}
          renderOrder={1}
        />
      ))}
    </group>
  );
}

function UnoSceneContent(p: {
  stage: UnoStage3DProps;
  seated: readonly UnoSeatedAnchor[];
  animRef: MutableRefObject<UnoAnimState>;
  shakeRef: MutableRefObject<TableCameraShakeState>;
}) {
  const { stage, seated, animRef, shakeRef } = p;
  const preset = QUALITY_PRESETS[stage.quality];
  const atlas = useMemo(() => createUnoCardAtlas(), []);
  const [maxDistance, setMaxDistance] = useState(16);
  useEffect(() => () => atlas.dispose(), [atlas]);
  const activeSeat = seated.find((e) => e.seat.isActive) ?? seated[0];
  const activeAngle = activeSeat
    ? Math.atan2(activeSeat.anchor.position[2], activeSeat.anchor.position[0])
    : Math.PI / 2;
  const discardPoses = useMemo(
    () => buildUnoDiscardPoses(stage.recentDiscards, stage.topDiscard),
    [stage.recentDiscards, stage.topDiscard],
  );
  const opponentFans = useMemo(() => buildUnoOpponentFans(seated), [seated]);
  const pending = stage.pendingDrawCount ?? 0;
  const canDraw = Boolean(stage.canDraw);
  const sharedCard = { atlas, backTheme: 'uno-dark' as const };

  return (
    <>
      <TabletopLightingRig
        shadows={preset.shadows}
        shadowMapSize={preset.shadowMapSize}
        theme="amber"
        enableIbl={preset.enableIbl}
        enableAtmosphere={preset.enableAtmosphere}
        shadowExtent={6.5}
      />
      <TabletopSurface width={8.6} depth={6.8} surfaceY={0} feltColor="#3d1714" brassTrim />
      <DirectionRing3D
        radius={2.15}
        color={UNO_COLOR_HEX[stage.activeColor]}
        direction={stage.direction}
        activeSeatAngleRad={activeAngle}
        surfaceY={0.024}
      />
      <UnoFloorGlows drawActive={pending > 0 || canDraw} drawUrgent={pending > 0} seats={seated} />
      <InstancedCardDeck3D
        count={stage.drawPileCount}
        position={UNO_DRAW_POS}
        surfaceY={0}
        canClick={canDraw && stage.drawPileCount > 0}
        onClick={stage.onClickDrawPile}
        {...sharedCard}
      />
      <InstancedCardBatch3D cards={discardPoses} maxInstances={16} {...sharedCard} />
      <InstancedOpponentFans3D fans={opponentFans} {...sharedCard} />
      <AnimatedCardFlights3D
        getFlights={() => animRef.current.flights}
        maxFlights={16}
        {...sharedCard}
      />
      <TabletopVfx
        enabled={preset.enableParticles}
        surfaceY={0.02}
        getVfxState={() => ({
          coinArcs: [],
          burstRings: animRef.current.burstRings,
          confetti: animRef.current.confetti,
        })}
      />
      <ResponsiveTableCameraRig
        basePosition={UNO_CAM_POS}
        baseTarget={UNO_CAM_TARGET}
        portraitTarget={[0, 0.05, 0.25]}
        fov={39}
        fitHalfWidth={4.4}
        minMaxDistance={16}
        shakeRef={shakeRef}
        onMaxDistanceChange={setMaxDistance}
      />
      <OrbitControls
        makeDefault
        target={UNO_CAM_TARGET}
        enableDamping
        dampingFactor={0.08}
        minDistance={5.0}
        maxDistance={maxDistance}
        minPolarAngle={0.28}
        maxPolarAngle={Math.PI / 2.25}
      />
    </>
  );
}

/** 3D UNO tabletop stage with amber parlor lighting, direction ring, instanced piles, opponent fans, card flights, and VFX. */
export function UnoStage3D(props: UnoStage3DProps) {
  const { playNonce = 0, drawNonce = 0, burstNonce = 0, paused = false } = props;
  const animRef = useRef<UnoAnimState>({ flights: [], burstRings: [], confetti: [] });
  const shakeRef = useRef<TableCameraShakeState>({ age: 1, duration: 0, intensity: 0 });
  const renderRef = useRef<() => void>(() => undefined);
  const noncesRef = useRef({ play: playNonce, draw: drawNonce, burst: burstNonce });
  const seated = useMemo(() => buildUnoSeatAnchors(props.seats), [props.seats]);
  const currentActiveSeatId = seated.find((e) => e.seat.isActive)?.seat.id ?? null;
  const prevActiveSeatIdRef = useRef<string | null>(currentActiveSeatId);
  const latestRef = useRef({
    seated,
    topDiscard: props.topDiscard,
    activeColor: props.activeColor,
  });
  latestRef.current = { seated, topDiscard: props.topDiscard, activeColor: props.activeColor };

  useEffect(() => {
    const prev = noncesRef.current;
    const prevSnap = `${prev.play}:${prev.draw}:${prev.burst}`;
    const { seated: curSeats, topDiscard, activeColor } = latestRef.current;
    const shake = syncUnoNonces(
      prev,
      { play: playNonce, draw: drawNonce, burst: burstNonce },
      animRef.current,
      curSeats,
      prevActiveSeatIdRef.current,
      topDiscard,
      activeColor,
    );
    if (shake) shakeRef.current = shake;
    if (prevSnap !== `${prev.play}:${prev.draw}:${prev.burst}`) renderRef.current();
  }, [playNonce, drawNonce, burstNonce]);

  useEffect(() => {
    prevActiveSeatIdRef.current = currentActiveSeatId;
  }, [currentActiveSeatId]);

  const seatsKey = props.seats
    .map((s) => `${s.id}:${s.handCount}:${Number(s.isActive)}:${Number(s.isUnoAlert)}`)
    .join('|');
  const invalidateKey = [
    props.quality,
    props.drawPileCount,
    props.topDiscard?.id ?? '',
    props.activeColor,
    props.direction,
    props.pendingDrawCount ?? 0,
    Number(Boolean(props.canDraw)),
    seatsKey,
  ].join('|');
  const invalidateDeps = useMemo(() => [invalidateKey], [invalidateKey]);

  return (
    <TabletopStage
      quality={props.quality}
      camera={{ position: UNO_CAM_POS, fov: 39, near: 0.5, far: 80 }}
      paused={paused}
      touchAction="none"
      toneMappingExposure={1.0}
      hasActiveMotion={() => isUnoAnimActive(animRef.current, shakeRef.current, paused)}
      onTick={(delta) => tickUnoAnim(animRef.current, delta, paused)}
      invalidateDeps={invalidateDeps}
      statsGetterRef={props.statsGetterRef}
      requestRenderRef={renderRef}
      vignetteBackground={UNO_VIGNETTE}
    >
      <UnoSceneContent stage={props} seated={seated} animRef={animRef} shakeRef={shakeRef} />
    </TabletopStage>
  );
}
