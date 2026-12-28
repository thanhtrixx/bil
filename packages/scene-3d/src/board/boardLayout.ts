import { clamp } from '@bil/shared';

/**
 * Board geometry constants:
 * - Corner tiles: 1.5 x 1.5
 * - Edge tiles: 1.0 (along edge) x 1.5 (depth)
 * - 9 edge tiles + 2 corners = 12.0 total playable board width.
 * - Center inner square spans [-4.5, +4.5] on X and Z.
 */
export const CORNER_SIZE = 1.5;
export const EDGE_WIDTH = 1.0;
export const EDGE_DEPTH = 1.5;
export const BOARD_SIZE = 12.0;
export const BOARD_HALF = BOARD_SIZE / 2; // 6.0
export const INNER_HALF = BOARD_HALF - EDGE_DEPTH; // 4.5
export const TILE_SURFACE_Y = 0.12;

/** World-space position, Y-rotation, and footprint dimensions for a single board tile. */
export interface TileTransform {
  index: number;
  position: [number, number, number];
  rotationY: number;
  width: number;
  depth: number;
  isCorner: boolean;
}

/** Compute the world-space center, rotation, and size for tileIndex (0-39). */
export function getTileTransform(tileIndex: number): TileTransform {
  const idx = ((tileIndex % 40) + 40) % 40;
  const edgeCenterOffset = BOARD_HALF - EDGE_DEPTH / 2; // 5.25
  const cornerOffset = BOARD_HALF - CORNER_SIZE / 2; // 5.25

  if (idx === 0) {
    return {
      index: 0,
      position: [cornerOffset, TILE_SURFACE_Y, cornerOffset],
      rotationY: 0,
      width: CORNER_SIZE,
      depth: CORNER_SIZE,
      isCorner: true,
    };
  }
  if (idx > 0 && idx < 10) {
    // Bottom edge: right -> left (+X to -X)
    const x = INNER_HALF - (idx - 0.5) * EDGE_WIDTH;
    return {
      index: idx,
      position: [x, TILE_SURFACE_Y, edgeCenterOffset],
      rotationY: 0,
      width: EDGE_WIDTH,
      depth: EDGE_DEPTH,
      isCorner: false,
    };
  }
  if (idx === 10) {
    return {
      index: 10,
      position: [-cornerOffset, TILE_SURFACE_Y, cornerOffset],
      rotationY: -Math.PI / 2,
      width: CORNER_SIZE,
      depth: CORNER_SIZE,
      isCorner: true,
    };
  }
  if (idx > 10 && idx < 20) {
    // Left edge: bottom -> top (+Z to -Z)
    const z = INNER_HALF - (idx - 10 - 0.5) * EDGE_WIDTH;
    return {
      index: idx,
      position: [-edgeCenterOffset, TILE_SURFACE_Y, z],
      rotationY: -Math.PI / 2,
      width: EDGE_WIDTH,
      depth: EDGE_DEPTH,
      isCorner: false,
    };
  }
  if (idx === 20) {
    return {
      index: 20,
      position: [-cornerOffset, TILE_SURFACE_Y, -cornerOffset],
      rotationY: Math.PI,
      width: CORNER_SIZE,
      depth: CORNER_SIZE,
      isCorner: true,
    };
  }
  if (idx > 20 && idx < 30) {
    // Top edge: left -> right (-X to +X)
    const x = -INNER_HALF + (idx - 20 - 0.5) * EDGE_WIDTH;
    return {
      index: idx,
      position: [x, TILE_SURFACE_Y, -edgeCenterOffset],
      rotationY: Math.PI,
      width: EDGE_WIDTH,
      depth: EDGE_DEPTH,
      isCorner: false,
    };
  }
  if (idx === 30) {
    return {
      index: 30,
      position: [cornerOffset, TILE_SURFACE_Y, -cornerOffset],
      rotationY: Math.PI / 2,
      width: CORNER_SIZE,
      depth: CORNER_SIZE,
      isCorner: true,
    };
  }
  // Right edge: top -> bottom (-Z to +Z)
  const z = -INNER_HALF + (idx - 30 - 0.5) * EDGE_WIDTH;
  return {
    index: idx,
    position: [edgeCenterOffset, TILE_SURFACE_Y, z],
    rotationY: Math.PI / 2,
    width: EDGE_WIDTH,
    depth: EDGE_DEPTH,
    isCorner: false,
  };
}

/** Convert tile-local (lx, lz, ly) coordinates into world-space [x, y, z] coordinates. */
export function tileLocalToWorld(
  t: TileTransform,
  lx: number,
  lz: number,
  ly = 0,
): [number, number, number] {
  const cos = Math.cos(t.rotationY);
  const sin = Math.sin(t.rotationY);
  const wx = t.position[0] + lx * cos + lz * sin;
  const wz = t.position[2] - lx * sin + lz * cos;
  return [wx, TILE_SURFACE_Y + ly, wz];
}

/** Compute the world-space slot coordinate for a player token on tileIndex, handling Jail vs Just Visiting. */
export function getTokenSlotPosition(
  tileIndex: number,
  slotIndex: number,
  totalOnTile: number,
  inJail: boolean,
): [number, number, number] {
  const t = getTileTransform(tileIndex);
  if (tileIndex === 10) {
    if (inJail) {
      const col = slotIndex % 2;
      const row = Math.floor(slotIndex / 2);
      return tileLocalToWorld(t, 0.16 + col * 0.28, -0.18 + row * 0.28);
    }
    // Just visiting outer rim
    const angle = (slotIndex / Math.max(1, totalOnTile)) * Math.PI * 0.75;
    return tileLocalToWorld(t, -0.45 + Math.cos(angle) * 0.22, 0.45 - Math.sin(angle) * 0.15);
  }

  if (totalOnTile <= 1) {
    return tileLocalToWorld(t, 0, t.isCorner ? 0 : 0.12);
  }

  const cols = totalOnTile <= 2 ? 2 : 2;
  const col = slotIndex % cols;
  const row = Math.floor(slotIndex / cols);
  const lx = (col - 0.5) * 0.36;
  const lz = (t.isCorner ? -0.15 : 0.05) + row * 0.34;
  return tileLocalToWorld(t, lx, lz);
}

/** Compute world-space positions and rotation for 1-4 houses or a hotel (houses === 5) on tileIndex. */
export function getBuildingPositions(
  tileIndex: number,
  houses: number,
): { positions: [number, number, number][]; rotationY: number; isHotel: boolean } {
  const t = getTileTransform(tileIndex);
  if (houses <= 0) {
    return { positions: [], rotationY: t.rotationY, isHotel: false };
  }
  if (houses === 5) {
    return {
      positions: [tileLocalToWorld(t, 0, -0.56)],
      rotationY: t.rotationY,
      isHotel: true,
    };
  }
  const spacing = 0.22;
  const startX = -((houses - 1) * spacing) / 2;
  const positions: [number, number, number][] = [];
  for (let i = 0; i < houses; i++) {
    positions.push(tileLocalToWorld(t, startX + i * spacing, -0.56));
  }
  return { positions, rotationY: t.rotationY, isHotel: false };
}

/** Compute the world-space transform for a tile's ownership marker strip. */
export function getOwnershipMarkerTransform(tileIndex: number): {
  position: [number, number, number];
  rotationY: number;
} {
  const t = getTileTransform(tileIndex);
  return { position: tileLocalToWorld(t, 0, 0.68, 0.025), rotationY: t.rotationY };
}

function isOnBoardTrack(x: number, z: number): boolean {
  const insideOuter = Math.abs(x) <= BOARD_HALF && Math.abs(z) <= BOARD_HALF;
  const outsideInner = Math.abs(x) >= INNER_HALF || Math.abs(z) >= INNER_HALF;
  return insideOuter && outsideInner;
}

function getHorizontalEdgeTile(x: number, isBottom: boolean): number {
  if (isBottom) {
    if (x >= INNER_HALF) return 0;
    if (x <= -INNER_HALF) return 10;
    return clamp(Math.floor(INNER_HALF - x) + 1, 1, 9);
  }
  if (x <= -INNER_HALF) return 20;
  if (x >= INNER_HALF) return 30;
  return clamp(Math.floor(x + INNER_HALF) + 21, 21, 29);
}

/** Map a world-space (x, z) board hit point to its tileIndex (0-39), or null if outside the track. */
export function getTileIndexFromWorldPoint(x: number, z: number): number | null {
  if (!isOnBoardTrack(x, z)) return null;
  if (z >= INNER_HALF) return getHorizontalEdgeTile(x, true);
  if (z <= -INNER_HALF) return getHorizontalEdgeTile(x, false);
  if (x <= -INNER_HALF) return clamp(Math.floor(INNER_HALF - z) + 11, 11, 19);
  if (x >= INNER_HALF) return clamp(Math.floor(z + INNER_HALF) + 31, 31, 39);
  return null;
}
