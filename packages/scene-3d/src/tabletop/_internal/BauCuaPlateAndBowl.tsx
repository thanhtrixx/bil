import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { type MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { TabletopCoinArcSpec, TabletopConfettiSpec } from '../TabletopVfx';
import {
  BAU_CUA_BOWL_HEIGHT,
  BAU_CUA_BOWL_RADIUS,
  BAU_CUA_PLATE_POS,
  BAU_CUA_PLATE_RADIUS,
  BAU_CUA_SURFACE_Y,
  type BauCuaBowlPhase,
  clampBowlPeek,
  computeBauCuaBowlPose,
  stepBowlOpenProgress,
} from './bauCuaMotion';
import { createBauCuaBowlTexture, createBauCuaPlateTexture } from './bauCuaTextures';

export interface BauCuaAnimRefState {
  openProgress: number;
  shakeAge: number;
  shakeDuration: number;
  dragPeek: number;
  diceRollAge: number;
  diceRollDuration: number;
  coinArcs: TabletopCoinArcSpec[];
  confetti: TabletopConfettiSpec[];
}

function mapPhaseToBowl(
  phase: 'BETTING' | 'SHAKING' | 'REVEALED',
  shakingNow: boolean,
): BauCuaBowlPhase {
  if (phase === 'SHAKING' || shakingNow) return 'shaking';
  if (phase === 'REVEALED') return 'revealed';
  return 'closed';
}

function createPlateGeometry(): THREE.LatheGeometry {
  const r = BAU_CUA_PLATE_RADIUS;
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r * 0.68, 0),
    new THREE.Vector2(r * 0.78, 0.06),
    new THREE.Vector2(r * 0.96, 0.16),
    new THREE.Vector2(r, 0.21),
    new THREE.Vector2(r * 0.93, 0.22),
    new THREE.Vector2(r * 0.72, 0.09),
    new THREE.Vector2(0, 0.075),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  // Project planar top-down UVs so the lotus porcelain pattern centers cleanly on the plate.
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const diameter = r * 2;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / diameter + 0.5, 0.5 - pos.getZ(i) / diameter);
  }
  uv.needsUpdate = true;
  return geo;
}

function createBowlGeometry(): THREE.LatheGeometry {
  const r = BAU_CUA_BOWL_RADIUS;
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * BAU_CUA_BOWL_HEIGHT));
  }
  return new THREE.LatheGeometry(pts, 40);
}

/** Ceramic blue-lotus plate and interactive drag-to-peek lacquered red-and-gold bowl. */
export function BauCuaPlateAndBowl({
  phase,
  animRef,
  onRequestShake,
  onDraggingChange,
}: {
  phase: 'BETTING' | 'SHAKING' | 'REVEALED';
  animRef: MutableRefObject<BauCuaAnimRefState>;
  onRequestShake?: () => void;
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const { invalidate } = useThree();
  const bowlRef = useRef<THREE.Group>(null);
  const draggingRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number; moved: boolean }>({
    x: 0,
    y: 0,
    moved: false,
  });
  const onDraggingChangeRef = useRef(onDraggingChange);
  onDraggingChangeRef.current = onDraggingChange;

  const plateGeo = useMemo(() => createPlateGeometry(), []);
  const bowlGeo = useMemo(() => createBowlGeometry(), []);
  const plateTex = useMemo(() => createBauCuaPlateTexture(), []);
  const bowlTex = useMemo(() => createBauCuaBowlTexture(), []);

  useEffect(() => {
    return () => {
      if (document.body.style.cursor === 'grabbing' || document.body.style.cursor === 'grab') {
        document.body.style.cursor = 'auto';
      }
      plateGeo.dispose();
      bowlGeo.dispose();
      plateTex.dispose();
      bowlTex.dispose();
    };
  }, [plateGeo, bowlGeo, plateTex, bowlTex]);

  useEffect(() => {
    if (phase !== 'BETTING' && draggingRef.current) {
      draggingRef.current = false;
      onDraggingChangeRef.current?.(false);
      document.body.style.cursor = 'auto';
    }
    if (phase !== 'BETTING' && document.body.style.cursor === 'grab') {
      document.body.style.cursor = 'auto';
    }
  }, [phase]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = dragStartRef.current.y - e.clientY;
      if (Math.hypot(dx, dy) > 8) dragStartRef.current.moved = true;
      animRef.current.dragPeek = clampBowlPeek((Math.abs(dx) * 0.8 + Math.max(0, dy)) / 140);
      invalidate();
    };
    const finishDrag = (allowClick: boolean) => {
      if (!draggingRef.current) return;
      const wasClick = allowClick && !dragStartRef.current.moved;
      draggingRef.current = false;
      onDraggingChangeRef.current?.(false);
      document.body.style.cursor = 'auto';
      // Leave dragPeek at its current value so useFrame smoothly eases the bowl back shut.
      if (wasClick) onRequestShake?.();
      invalidate();
    };
    const onUp = () => finishDrag(true);
    const onCancel = () => finishDrag(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
    };
  }, [animRef, invalidate, onRequestShake]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    const anim = animRef.current;
    const shakingNow = anim.shakeAge < anim.shakeDuration;
    const bowlPhase = mapPhaseToBowl(phase, shakingNow);
    anim.openProgress = stepBowlOpenProgress(anim.openProgress, bowlPhase, dt);
    if (!draggingRef.current && anim.dragPeek > 0) {
      anim.dragPeek = Math.max(0, anim.dragPeek - dt * 4.5);
    }
    const pose = computeBauCuaBowlPose({
      phase: bowlPhase,
      shakeProgress: anim.shakeDuration > 0 ? anim.shakeAge / anim.shakeDuration : 1,
      openProgress: anim.openProgress,
      dragPeek: anim.dragPeek,
    });
    const grp = bowlRef.current;
    if (grp) {
      grp.position.set(pose.position[0], pose.position[1], pose.position[2]);
      grp.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]);
    }
  });

  const handleBowlDown = (e: ThreeEvent<PointerEvent>) => {
    if (phase !== 'BETTING') return;
    e.stopPropagation();
    draggingRef.current = true;
    onDraggingChangeRef.current?.(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, moved: false };
    document.body.style.cursor = 'grabbing';
  };

  return (
    <group>
      <mesh
        geometry={plateGeo}
        position={[BAU_CUA_PLATE_POS[0], BAU_CUA_PLATE_POS[1], BAU_CUA_PLATE_POS[2]]}
        receiveShadow
        castShadow
      >
        <meshStandardMaterial map={plateTex.texture} roughness={0.18} metalness={0.04} />
      </mesh>

      <group
        ref={bowlRef}
        position={[BAU_CUA_PLATE_POS[0], BAU_CUA_SURFACE_Y + 0.08, BAU_CUA_PLATE_POS[2]]}
        onPointerDown={handleBowlDown}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (!draggingRef.current && phase === 'BETTING') document.body.style.cursor = 'grab';
        }}
        onPointerOut={() => {
          if (!draggingRef.current && phase === 'BETTING') document.body.style.cursor = 'auto';
        }}
      >
        <mesh geometry={bowlGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={bowlTex.texture}
            roughness={0.2}
            metalness={0.14}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <torusGeometry args={[BAU_CUA_BOWL_RADIUS - 0.012, 0.032, 10, 40]} />
          <meshStandardMaterial color="#e6b02e" metalness={0.85} roughness={0.24} />
        </mesh>
        <mesh position={[0, BAU_CUA_BOWL_HEIGHT + 0.04, 0]} castShadow>
          <sphereGeometry args={[0.18, 18, 14]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.22} />
        </mesh>
        <mesh position={[0, BAU_CUA_BOWL_HEIGHT - 0.03, 0]}>
          <cylinderGeometry args={[0.25, 0.3, 0.055, 18]} />
          <meshStandardMaterial color="#d97706" metalness={0.84} roughness={0.28} />
        </mesh>
      </group>
    </group>
  );
}
