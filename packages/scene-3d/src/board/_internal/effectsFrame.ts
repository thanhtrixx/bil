import * as THREE from 'three';
import type { useAnimationDirector } from '../../director/animationDirector';
import { getTileTransform, TILE_SURFACE_Y } from '../boardLayout';

export const MAX_COINS = 36;
export const MAX_CONFETTI = 96;
export const MAX_MONOPOLY_RINGS = 4;

type DirectorState = ReturnType<typeof useAnimationDirector.getState>;

export interface EffectsFrameRefs {
  ring: THREE.Mesh | null;
  ringMat: THREE.MeshBasicMaterial | null;
  coins: THREE.InstancedMesh | null;
  confetti: THREE.InstancedMesh | null;
  monopoly: THREE.InstancedMesh | null;
  card: THREE.Group | null;
  cardFrontMat: THREE.MeshStandardMaterial | null;
  jailBars: THREE.Group | null;
}

const CONFETTI_PALETTE = ['#facc15', '#ef4444', '#3b82f6', '#22c55e', '#ec4899'] as const;

function getWorldAnchor(tile: number | 'center'): [number, number, number] {
  if (tile === 'center') return [0, TILE_SURFACE_Y + 0.35, 0];
  const t = getTileTransform(tile);
  return [t.position[0], TILE_SURFACE_Y + 0.15, t.position[2]];
}

function updateJailBars(
  jailBars: THREE.Group | null,
  anim: DirectorState['jailAnim'],
  anyInJail: boolean,
): void {
  if (!jailBars) return;
  if (!anim) {
    jailBars.visible = anyInJail;
    jailBars.position.y = TILE_SURFACE_Y + (anyInJail ? 0 : 0.65);
    return;
  }

  const p = Math.min(1, anim.age / anim.duration);
  const yOffset =
    anim.mode === 'drop'
      ? (1 - p) * 0.65 + Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p) * 0.22
      : p * 0.65;
  jailBars.visible = true;
  jailBars.position.y = TILE_SURFACE_Y + yOffset;
}

function hideOptionalEffects(refs: EffectsFrameRefs): void {
  if (refs.ring) refs.ring.visible = false;
  if (refs.coins) refs.coins.count = 0;
  if (refs.confetti) refs.confetti.count = 0;
  if (refs.monopoly) refs.monopoly.count = 0;
  if (refs.card) refs.card.visible = false;
}

function updateBurstRing(
  ring: THREE.Mesh | null,
  ringMat: THREE.MeshBasicMaterial | null,
  bursts: DirectorState['vfxBursts'],
): void {
  if (!ring || !ringMat) return;
  const latest = bursts[bursts.length - 1];
  if (!latest) {
    ring.visible = false;
    return;
  }

  const t = Math.min(1, latest.age / latest.duration);
  const tile = getTileTransform(latest.tileIndex);
  ring.visible = true;
  ring.position.set(tile.position[0], TILE_SURFACE_Y + 0.08 + t * 0.55, tile.position[2]);
  ring.scale.setScalar(0.5 + t * 1.1);
  ringMat.color.set(latest.color);
  ringMat.opacity = (1 - t) * 0.85;
}

function writeArcCoins(
  mesh: THREE.InstancedMesh,
  arc: DirectorState['coinArcs'][number],
  startIdx: number,
  elapsedTime: number,
  dummy: THREE.Object3D,
): number {
  const pFrom = getWorldAnchor(arc.fromTile);
  const pTo = getWorldAnchor(arc.toTile);
  const baseT = Math.min(1, arc.age / arc.duration);
  let coinIdx = startIdx;

  for (let i = 0; i < arc.count && coinIdx < MAX_COINS; i++) {
    const stagger = i * 0.07;
    const localT = THREE.MathUtils.clamp((baseT - stagger) / (1 - stagger * 0.5), 0, 1);
    if (localT <= 0 || localT >= 1) continue;

    const x = THREE.MathUtils.lerp(pFrom[0], pTo[0], localT);
    const z = THREE.MathUtils.lerp(pFrom[2], pTo[2], localT);
    const y = THREE.MathUtils.lerp(pFrom[1], pTo[1], localT) + Math.sin(localT * Math.PI) * 1.65;

    dummy.position.set(x, y, z);
    dummy.rotation.set(Math.PI / 2, elapsedTime * 8 + i, localT * Math.PI * 2);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(coinIdx++, dummy.matrix);
  }
  return coinIdx;
}

function updateCoinArcs(
  mesh: THREE.InstancedMesh | null,
  coinArcs: DirectorState['coinArcs'],
  elapsedTime: number,
  dummy: THREE.Object3D,
): void {
  if (!mesh) return;
  let coinIdx = 0;
  for (const arc of coinArcs) {
    coinIdx = writeArcCoins(mesh, arc, coinIdx, elapsedTime, dummy);
  }
  mesh.count = coinIdx;
  if (coinIdx > 0) mesh.instanceMatrix.needsUpdate = true;
}

function updateCardFlip(
  card: THREE.Group | null,
  cardFrontMat: THREE.MeshStandardMaterial | null,
  cf: DirectorState['cardFlip'],
  cameraPos: THREE.Vector3,
): void {
  if (!card || !cardFrontMat) return;
  if (!cf) {
    card.visible = false;
    return;
  }

  card.visible = true;
  const t = Math.min(1, cf.age / cf.duration);
  const startCoord = cf.deck === 'chance' ? 2.25 : -2.25;
  const lift = Math.sin(t * Math.PI);

  card.position.set(
    THREE.MathUtils.lerp(startCoord, 0, lift * 0.45),
    TILE_SURFACE_Y + 0.18 + lift * 1.8,
    THREE.MathUtils.lerp(startCoord, 0, lift * 0.45),
  );
  card.lookAt(cameraPos);
  card.rotateY(t * Math.PI);
  cardFrontMat.color.set(cf.deck === 'chance' ? '#ea580c' : '#0284c7');
}

function updateMonopolyFlash(
  mesh: THREE.InstancedMesh | null,
  mf: DirectorState['monopolyFlash'],
  dummy: THREE.Object3D,
): void {
  if (!mesh) return;
  if (!mf) {
    mesh.count = 0;
    return;
  }

  const t = Math.min(1, mf.age / mf.duration);
  const pulse = 1 + Math.sin(t * Math.PI * 3) * 0.18;
  const limit = Math.min(mf.tileIndices.length, MAX_MONOPOLY_RINGS);

  for (let idx = 0; idx < limit; idx++) {
    const tile = getTileTransform(mf.tileIndices[idx]!);
    dummy.position.set(tile.position[0], TILE_SURFACE_Y + 0.03, tile.position[2]);
    dummy.rotation.set(-Math.PI / 2, 0, tile.rotationY);
    dummy.scale.setScalar(pulse);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
  }
  mesh.count = limit;
  mesh.instanceMatrix.needsUpdate = true;
}

function writeBurstConfetti(
  mesh: THREE.InstancedMesh,
  burst: DirectorState['celebrationConfetti'][number],
  startIdx: number,
  dummy: THREE.Object3D,
  colorObj: THREE.Color,
): number {
  const origin = getWorldAnchor(burst.tileIndex);
  const t = Math.min(1, burst.age / burst.duration);
  const perBurst = 24;
  let cIdx = startIdx;

  for (let i = 0; i < perBurst && cIdx < MAX_CONFETTI; i++) {
    const ang = ((burst.seed + i * 137.5) % 360) * (Math.PI / 180);
    const speed = 0.8 + ((i * 19) % 10) * 0.12;
    const vx = Math.cos(ang) * speed;
    const vz = Math.sin(ang) * speed;
    const vy = 2.4 + ((i * 7) % 5) * 0.25;

    const x = origin[0] + vx * t;
    const z = origin[2] + vz * t;
    const y = Math.max(TILE_SURFACE_Y + 0.02, origin[1] + vy * t - 2.2 * t * t);

    dummy.position.set(x, y, z);
    dummy.rotation.set(t * 7 + i, t * 5 + i, t * 6);
    dummy.scale.setScalar(1 - t * 0.4);
    dummy.updateMatrix();
    mesh.setMatrixAt(cIdx, dummy.matrix);
    colorObj.set(CONFETTI_PALETTE[i % CONFETTI_PALETTE.length]!);
    mesh.setColorAt(cIdx, colorObj);
    cIdx++;
  }
  return cIdx;
}

function updateConfetti(
  mesh: THREE.InstancedMesh | null,
  bursts: DirectorState['celebrationConfetti'],
  dummy: THREE.Object3D,
  colorObj: THREE.Color,
): void {
  if (!mesh) return;
  let cIdx = 0;
  for (const burst of bursts) {
    cIdx = writeBurstConfetti(mesh, burst, cIdx, dummy, colorObj);
  }
  mesh.count = cIdx;
  if (cIdx <= 0) return;

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export function updateEffectsFrame(
  refs: EffectsFrameRefs,
  dir: DirectorState,
  anyInJail: boolean,
  enabled: boolean,
  elapsedTime: number,
  cameraPos: THREE.Vector3,
  dummy: THREE.Object3D,
  colorObj: THREE.Color,
): void {
  updateJailBars(refs.jailBars, dir.jailAnim, anyInJail);

  if (!enabled) {
    hideOptionalEffects(refs);
    return;
  }

  updateBurstRing(refs.ring, refs.ringMat, dir.vfxBursts);
  updateCoinArcs(refs.coins, dir.coinArcs, elapsedTime, dummy);
  updateCardFlip(refs.card, refs.cardFrontMat, dir.cardFlip, cameraPos);
  updateMonopolyFlash(refs.monopoly, dir.monopolyFlash, dummy);
  updateConfetti(refs.confetti, dir.celebrationConfetti, dummy, colorObj);
}
