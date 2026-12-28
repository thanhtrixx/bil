import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  type CardDimensionsProps,
  type CardFlightItem,
  type CardInstancePose,
  createInstancedCardAtlasMaterial,
  createSingleAtlasCardGeometry,
  DEFAULT_CARD_HEIGHT,
  DEFAULT_CARD_THICKNESS,
  DEFAULT_CARD_WIDTH,
  flushCardMesh,
  type OpponentCardFanSpec,
  resetDeckCursor,
  writeActiveFlights,
  writeDeckToMesh,
  writeOpponentFansToMesh,
  writeRect,
} from './_internal/card3dHelpers';
import type { CardAtlasBundle, CardBackTheme } from './cardTextures';
import { writePoseInstanceMatrix } from './tabletopInstanceUtils';

export type { CardDimensionsProps, CardFlightItem, CardInstancePose, OpponentCardFanSpec };
export { createInstancedCardAtlasMaterial, createSingleAtlasCardGeometry };

/** Props for the single-draw-call beveled card deck stack. */
export interface InstancedCardDeck3DProps extends CardDimensionsProps {
  count: number;
  position: readonly [number, number, number];
  yaw?: number;
  atlas: CardAtlasBundle;
  backTheme: CardBackTheme;
  maxLayers?: number;
  canClick?: boolean;
  onClick?: () => void;
  surfaceY?: number;
}

/** Props for rendering all opponent face-down card fans in one instanced draw call. */
export interface InstancedOpponentFans3DProps extends CardDimensionsProps {
  fans: readonly OpponentCardFanSpec[];
  atlas: CardAtlasBundle;
  backTheme: CardBackTheme;
  maxCards?: number;
}

/** Props for rendering posed face-up or mid-flip cards in one instanced draw call. */
export interface InstancedCardBatch3DProps extends CardDimensionsProps {
  cards: readonly CardInstancePose[];
  atlas: CardAtlasBundle;
  backTheme: CardBackTheme;
  maxInstances?: number;
}

/** Props for rendering flying card deal/play arcs in one instanced draw call without React state churn. */
export interface AnimatedCardFlights3DProps extends CardDimensionsProps {
  getFlights: () => readonly CardFlightItem[];
  atlas: CardAtlasBundle;
  backTheme: CardBackTheme;
  maxFlights?: number;
}

function useInstancedCardResources(
  p: CardDimensionsProps & { atlas: CardAtlasBundle; backTheme: CardBackTheme },
  maxInstances: number,
) {
  const { atlas, backTheme } = p;
  const width = p.width ?? DEFAULT_CARD_WIDTH;
  const height = p.height ?? DEFAULT_CARD_HEIGHT;
  const thickness = p.thickness ?? DEFAULT_CARD_THICKNESS;
  const geoBundle = useMemo(() => {
    const geometry = createSingleAtlasCardGeometry(width, thickness, height);
    const frontRectAttr = new THREE.InstancedBufferAttribute(new Float32Array(maxInstances * 4), 4);
    geometry.setAttribute('aFrontRect', frontRectAttr);
    return { geometry, frontRectAttr };
  }, [width, height, thickness, maxInstances]);
  const material = useMemo(
    () => createInstancedCardAtlasMaterial(atlas, backTheme),
    [atlas, backTheme],
  );
  useEffect(() => () => geoBundle.geometry.dispose(), [geoBundle]);
  useEffect(() => () => material.dispose(), [material]);
  return { geometry: geoBundle.geometry, material, frontRectAttr: geoBundle.frontRectAttr };
}

/** Single-draw-call beveled card deck stack scaling visually with remaining card count (atlas is caller-owned). */
export function InstancedCardDeck3D(p: InstancedCardDeck3DProps) {
  const { count, position, yaw = 0, atlas, backTheme, maxLayers = 18, canClick = false } = p;
  const thickness = p.thickness ?? DEFAULT_CARD_THICKNESS;
  const baseY = p.surfaceY ?? position[1];
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const hoveredRef = useRef(false);
  const { geometry, material, frontRectAttr } = useInstancedCardResources(p, maxLayers);

  useEffect(() => {
    if (!canClick) resetDeckCursor(hoveredRef);
    return () => resetDeckCursor(hoveredRef);
  }, [canClick]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    writeDeckToMesh(
      mesh,
      frontRectAttr,
      count,
      maxLayers,
      position,
      baseY,
      yaw,
      thickness,
      atlas.getBackUvRect(backTheme),
    );
  }, [count, maxLayers, position, baseY, yaw, thickness, atlas, backTheme, frontRectAttr]);

  const interactive = canClick && Boolean(p.onClick);
  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, maxLayers]}
      castShadow
      receiveShadow
      frustumCulled={false}
      onClick={
        interactive
          ? (e: { stopPropagation: () => void }) => {
              e.stopPropagation();
              p.onClick?.();
            }
          : undefined
      }
      onPointerOver={
        canClick
          ? () => {
              hoveredRef.current = true;
              document.body.style.cursor = 'pointer';
            }
          : undefined
      }
      onPointerOut={canClick ? () => resetDeckCursor(hoveredRef) : undefined}
    />
  );
}

/** Single-draw-call renderer for all opponent face-down card fans on the tabletop (atlas is caller-owned). */
export function InstancedOpponentFans3D(p: InstancedOpponentFans3DProps) {
  const { fans, atlas, backTheme, maxCards = 96 } = p;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const { geometry, material, frontRectAttr } = useInstancedCardResources(p, maxCards);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    writeOpponentFansToMesh(mesh, frontRectAttr, fans, atlas.getBackUvRect(backTheme), maxCards);
  }, [fans, atlas, backTheme, maxCards, frontRectAttr]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, maxCards]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}

/** Single-draw-call renderer for posed face-up or mid-flip cards (atlas is caller-owned). */
export function InstancedCardBatch3D(p: InstancedCardBatch3DProps) {
  const { cards, atlas, maxInstances = 96 } = p;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const { geometry, material, frontRectAttr } = useInstancedCardResources(p, maxInstances);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const count = Math.min(cards.length, maxInstances);
    for (let i = 0; i < count; i++) {
      const card = cards[i]!;
      writePoseInstanceMatrix(mesh, i, card.position, card.rotation, card.scale ?? 1, dummy);
      writeRect(frontRectAttr, i, atlas.getFaceUvRect(card.faceKey));
    }
    flushCardMesh(mesh, frontRectAttr, count);
  }, [cards, atlas, maxInstances, frontRectAttr]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, maxInstances]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}

/** Single-draw-call animated card flight layer driven inside useFrame with zero React setState (atlas is caller-owned). */
export function AnimatedCardFlights3D(p: AnimatedCardFlights3DProps) {
  const { getFlights, atlas, backTheme, maxFlights = 32 } = p;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummyRef = useRef<THREE.Object3D>(new THREE.Object3D());
  const prevCountRef = useRef(-1);
  const { geometry, material, frontRectAttr } = useInstancedCardResources(p, maxFlights);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const slot = writeActiveFlights(
      mesh,
      frontRectAttr,
      getFlights(),
      maxFlights,
      atlas,
      backTheme,
      dummyRef.current,
    );
    if (slot === 0 && prevCountRef.current === 0) return;
    flushCardMesh(mesh, frontRectAttr, slot);
    prevCountRef.current = slot;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, maxFlights]}
      castShadow
      frustumCulled={false}
    />
  );
}
