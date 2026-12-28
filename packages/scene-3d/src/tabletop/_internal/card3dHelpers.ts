import { clamp } from '@bil/shared';
import type { MutableRefObject } from 'react';
import * as THREE from 'three';
import { createBeveledBoxGeometry } from '../../board/geometryUtils';
import type { CardAtlasBundle, CardBackTheme, CardUvRect } from '../cardTextures';
import { writePoseInstanceMatrix } from '../tabletopInstanceUtils';

/** Default playing card width in tabletop world units. */
export const DEFAULT_CARD_WIDTH = 0.72;
/** Default playing card height in tabletop world units. */
export const DEFAULT_CARD_HEIGHT = 1.0;
/** Default playing card thickness in tabletop world units. */
export const DEFAULT_CARD_THICKNESS = 0.016;
const DEFAULT_CARD_RADIUS = 0.004;

/** Single posed playing card instance referencing a face key inside a CardAtlasBundle. */
export interface CardInstancePose {
  readonly id: string;
  readonly faceKey: string;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale?: number;
}

/** Mutable in-flight card animation entry sampled each frame by AnimatedCardFlights3D. */
export interface CardFlightItem {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  faceKey: string;
  age: number;
  duration: number;
  arcHeight: number;
  startRot?: readonly [number, number, number];
  targetRot?: readonly [number, number, number];
  faceDown?: boolean;
  mode?: 'arc' | 'flip';
}

/** Shared sizing overrides for instanced 3D card renderers. */
export interface CardDimensionsProps {
  width?: number;
  height?: number;
  thickness?: number;
}

/** One opponent's face-down fanned hand poses. */
export interface OpponentCardFanSpec {
  readonly id: string;
  readonly poses: readonly {
    readonly position: readonly [number, number, number];
    readonly rotation: readonly [number, number, number];
    readonly scale?: number;
  }[];
}

function mirrorGroupUvs(
  uv: THREE.BufferAttribute,
  index: THREE.BufferAttribute | null,
  start: number,
  count: number,
): void {
  const visited = new Set<number>();
  for (let i = start; i < start + count; i++) {
    const vIdx = index ? index.getX(i) : i;
    if (visited.has(vIdx)) continue;
    visited.add(vIdx);
    uv.setXY(vIdx, 1 - uv.getX(vIdx), 1 - uv.getY(vIdx));
  }
}

function applyBackFaceUvMirror(geo: THREE.BufferGeometry): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const index = geo.getIndex();
  for (const group of geo.groups) {
    if (group.materialIndex === 3) mirrorGroupUvs(uv, index, group.start, group.count);
  }
  uv.needsUpdate = true;
}

/** Create a beveled card BufferGeometry with +Y front upright from south, -Y back mirrored, and groups cleared. */
export function createSingleAtlasCardGeometry(
  width = DEFAULT_CARD_WIDTH,
  thickness = DEFAULT_CARD_THICKNESS,
  height = DEFAULT_CARD_HEIGHT,
  radius = DEFAULT_CARD_RADIUS,
): THREE.BufferGeometry {
  const safeRadius = Math.min(radius, thickness * 0.25);
  const geo = createBeveledBoxGeometry(width, thickness, height, safeRadius, 4);
  applyBackFaceUvMirror(geo);
  geo.clearGroups();
  return geo;
}

/** Create a single PBR MeshStandardMaterial remapping front (+Y), back (-Y), and edge UVs via vertex hook. */
export function createInstancedCardAtlasMaterial(
  atlas: CardAtlasBundle,
  backTheme: CardBackTheme,
): THREE.MeshStandardMaterial {
  const backRect = atlas.getBackUvRect(backTheme);
  const edgeRect = atlas.edgeUvRect;
  const mat = new THREE.MeshStandardMaterial({
    map: atlas.texture,
    roughness: 0.34,
    metalness: 0.04,
  });
  mat.customProgramCacheKey = () => 'bil-instanced-card-atlas-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBackRect = {
      value: new THREE.Vector4(backRect.u0, backRect.v0, backRect.u1, backRect.v1),
    };
    shader.uniforms.uEdgeRect = {
      value: new THREE.Vector4(edgeRect.u0, edgeRect.v0, edgeRect.u1, edgeRect.v1),
    };
    // Three.js r188 standard vertex shader chunks: uv_pars_vertex & uv_vertex (vMapUv)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <uv_pars_vertex>',
        `#include <uv_pars_vertex>
attribute vec4 aFrontRect;
uniform vec4 uBackRect;
uniform vec4 uEdgeRect;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  vec4 bilCardRect = normal.y > 0.5 ? aFrontRect : (normal.y < -0.5 ? uBackRect : uEdgeRect);
  vMapUv = mix(bilCardRect.xy, bilCardRect.zw, vMapUv);
#endif`,
      );
  };
  return mat;
}

/** Writes one atlas UV sub-rectangle into the instanced front-rect buffer attribute. */
export function writeRect(
  attr: THREE.InstancedBufferAttribute,
  slot: number,
  rect: CardUvRect,
): void {
  attr.setXYZW(slot, rect.u0, rect.v0, rect.u1, rect.v1);
}

/** Updates instance count and marks matrix and front-rect attributes for GPU upload. */
export function flushCardMesh(
  mesh: THREE.InstancedMesh,
  frontRectAttr: THREE.InstancedBufferAttribute,
  count: number,
): void {
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  frontRectAttr.needsUpdate = true;
}

/** Resets document cursor back to auto when leaving a clickable card deck. */
export function resetDeckCursor(hoveredRef: MutableRefObject<boolean>): void {
  if (!hoveredRef.current) return;
  hoveredRef.current = false;
  document.body.style.cursor = 'auto';
}

/** Populates instanced deck layers stacked along +Y with slight yaw jitter. */
export function writeDeckToMesh(
  mesh: THREE.InstancedMesh,
  frontRectAttr: THREE.InstancedBufferAttribute,
  count: number,
  maxLayers: number,
  position: readonly [number, number, number],
  baseY: number,
  yaw: number,
  thickness: number,
  backRect: CardUvRect,
): void {
  const layers = count <= 0 ? 0 : clamp(Math.ceil(count / 3), 1, maxLayers);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < layers; i++) {
    const py = baseY + thickness * 0.5 + i * thickness * 1.03;
    const pos: [number, number, number] = [position[0], py, position[2]];
    writePoseInstanceMatrix(mesh, i, pos, [0, yaw + ((i % 3) - 1) * 0.012, Math.PI], 1, dummy);
    writeRect(frontRectAttr, i, backRect);
  }
  flushCardMesh(mesh, frontRectAttr, layers);
}

/** Populates all face-down opponent card fan poses into a single InstancedMesh. */
export function writeOpponentFansToMesh(
  mesh: THREE.InstancedMesh,
  frontRectAttr: THREE.InstancedBufferAttribute,
  fans: readonly OpponentCardFanSpec[],
  backRect: CardUvRect,
  maxCards: number,
): void {
  const dummy = new THREE.Object3D();
  let slot = 0;
  outer: for (const fan of fans) {
    for (const pose of fan.poses) {
      if (slot >= maxCards) break outer;
      writePoseInstanceMatrix(mesh, slot, pose.position, pose.rotation, pose.scale ?? 1, dummy);
      writeRect(frontRectAttr, slot, backRect);
      slot++;
    }
  }
  flushCardMesh(mesh, frontRectAttr, slot);
}

function writeFlightInstance(
  mesh: THREE.InstancedMesh,
  frontRectAttr: THREE.InstancedBufferAttribute,
  slot: number,
  item: CardFlightItem,
  atlas: CardAtlasBundle,
  backTheme: CardBackTheme,
  dummy: THREE.Object3D,
): void {
  const rawT = clamp(item.age / Math.max(0.001, item.duration), 0, 1);
  const t = item.mode === 'flip' ? rawT * rawT * (3 - 2 * rawT) : 1 - (1 - rawT) ** 3;
  const px = item.from[0] + (item.to[0] - item.from[0]) * t;
  const py =
    item.from[1] + (item.to[1] - item.from[1]) * t + Math.sin(rawT * Math.PI) * item.arcHeight;
  const pz = item.from[2] + (item.to[2] - item.from[2]) * t;
  const sRot = item.startRot ?? [0, 0, Math.PI];
  const tRot = item.targetRot ?? [0, 0, item.faceDown ? Math.PI : 0];
  const rot: [number, number, number] = [
    sRot[0] + (tRot[0] - sRot[0]) * t,
    sRot[1] + (tRot[1] - sRot[1]) * t,
    sRot[2] + (tRot[2] - sRot[2]) * t,
  ];
  writePoseInstanceMatrix(mesh, slot, [px, py, pz], rot, 1, dummy);
  const rect = item.faceDown ? atlas.getBackUvRect(backTheme) : atlas.getFaceUvRect(item.faceKey);
  writeRect(frontRectAttr, slot, rect);
}

/** Writes all active (age >= 0) card flight animations into the instanced flight mesh. */
export function writeActiveFlights(
  mesh: THREE.InstancedMesh,
  frontRectAttr: THREE.InstancedBufferAttribute,
  flights: readonly CardFlightItem[],
  maxFlights: number,
  atlas: CardAtlasBundle,
  backTheme: CardBackTheme,
  dummy: THREE.Object3D,
): number {
  let slot = 0;
  for (let i = 0; i < flights.length && slot < maxFlights; i++) {
    const item = flights[i]!;
    if (item.age < 0) continue;
    writeFlightInstance(mesh, frontRectAttr, slot, item, atlas, backTheme, dummy);
    slot++;
  }
  return slot;
}
