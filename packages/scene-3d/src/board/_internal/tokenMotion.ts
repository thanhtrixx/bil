import type { GameState, PlayerState } from '@bil/engine';
import * as THREE from 'three';
import type { useAnimationDirector } from '../../director/animationDirector';
import { getTileTransform, getTokenSlotPosition } from '../boardLayout';

type DirectorState = ReturnType<typeof useAnimationDirector.getState>;
type ActiveHop = NonNullable<DirectorState['activeHop']>;

export interface TokenMotionState {
  posVec: THREE.Vector3;
  curYaw: number;
  wasHopping: boolean;
  squashTime: number;
}

interface TokenPose {
  hopTilt: number;
  scaleY: number;
  scaleXZ: number;
}

export function getEdgeForwardYaw(tileIndex: number): number {
  const t = getTileTransform(tileIndex);
  // Face along counter-clockwise board progression
  return t.rotationY - Math.PI / 2;
}

function countTilePeers(
  players: readonly PlayerState[],
  displayedPositions: Record<string, number>,
  playerId: string,
  tile: number,
): { slotIdx: number; peersLen: number } {
  let peersLen = 0;
  let slotIdx = 0;
  for (const p of players) {
    if (p.bankrupt) continue;
    const pTile = displayedPositions[p.id] ?? p.position;
    if (pTile !== tile) continue;
    if (p.id === playerId) slotIdx = peersLen;
    peersLen++;
  }
  return { slotIdx, peersLen };
}

function computeHopPose(hop: ActiveHop, displayed: number, outPos: THREE.Vector3): TokenPose {
  const fromTile = hop.stepIndex === 0 ? displayed : hop.path[hop.stepIndex - 1]!;
  const toTile = hop.path[hop.stepIndex]!;
  const pFrom = getTokenSlotPosition(fromTile, 0, 1, false);
  const pTo = getTokenSlotPosition(toTile, 0, 1, false);
  const t = hop.stepProgress;
  const arcY = Math.sin(t * Math.PI) * 0.45;
  outPos.set(
    THREE.MathUtils.lerp(pFrom[0], pTo[0], t),
    pFrom[1] + arcY,
    THREE.MathUtils.lerp(pFrom[2], pTo[2], t),
  );
  return {
    hopTilt: Math.cos(t * Math.PI) * 0.16,
    scaleY: 1 + Math.sin(t * Math.PI) * 0.12,
    scaleXZ: 1 - Math.sin(t * Math.PI) * 0.06,
  };
}

function computeIdlePose(
  basePos: [number, number, number],
  isActive: boolean,
  elapsedTime: number,
  delta: number,
  motion: TokenMotionState,
): TokenPose {
  const bob = isActive ? Math.sin(elapsedTime * 3.2) * 0.035 + 0.035 : 0;
  motion.posVec.set(basePos[0], basePos[1] + bob, basePos[2]);

  if (motion.squashTime <= 0) {
    return { hopTilt: 0, scaleY: 1, scaleXZ: 1 };
  }

  motion.squashTime = Math.max(0, motion.squashTime - delta);
  const s = motion.squashTime / 0.32;
  const squash = Math.sin(s * Math.PI) * 0.22;
  return { hopTilt: 0, scaleY: 1 - squash, scaleXZ: 1 + squash * 0.55 };
}

function stepYaw(currentYaw: number, targetYaw: number, delta: number): number {
  let diff = targetYaw - currentYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return currentYaw + diff * Math.min(1, delta * 10);
}

export function updateTokenFrame(
  group: THREE.Group,
  player: PlayerState,
  isActive: boolean,
  gameState: GameState,
  dir: DirectorState,
  elapsedTime: number,
  delta: number,
  motion: TokenMotionState,
): void {
  const displayed = dir.displayedPositions[player.id] ?? player.position;
  const { slotIdx, peersLen } = countTilePeers(
    gameState.players,
    dir.displayedPositions,
    player.id,
    displayed,
  );
  const basePos = getTokenSlotPosition(displayed, slotIdx, peersLen, player.inJail);

  const activeHop =
    dir.activeHop && dir.activeHop.playerId === player.id && !dir.dice.rolling
      ? dir.activeHop
      : null;

  if (motion.wasHopping && !activeHop) {
    motion.squashTime = 0.32;
  }
  motion.wasHopping = activeHop !== null;

  const pose = activeHop
    ? computeHopPose(activeHop, displayed, motion.posVec)
    : computeIdlePose(basePos, isActive, elapsedTime, delta, motion);

  motion.curYaw = stepYaw(motion.curYaw, getEdgeForwardYaw(displayed), delta);

  group.position.copy(motion.posVec);
  group.rotation.set(pose.hopTilt, motion.curYaw, 0);
  group.scale.set(pose.scaleXZ, pose.scaleY, pose.scaleXZ);
}
