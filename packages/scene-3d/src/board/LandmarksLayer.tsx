import type { MapId } from '@bil/engine';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { getTileTransform, TILE_SURFACE_Y } from './boardLayout';
import { type ColoredPart, mergeColoredParts } from './geometryUtils';

interface LandmarksLayerProps {
  mapId: MapId;
}

function addTileParts(
  tileIndex: number,
  ox: number,
  oy: number,
  oz: number,
  parts: ColoredPart[],
  out: ColoredPart[],
  localYaw = 0,
): void {
  const t = getTileTransform(tileIndex);
  const cos = Math.cos(t.rotationY);
  const sin = Math.sin(t.rotationY);

  const tileQuat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    t.rotationY + localYaw,
  );
  const partQuat = new THREE.Quaternion();
  const partEuler = new THREE.Euler();
  const offsetVec = new THREE.Vector3();

  for (const p of parts) {
    offsetVec.set(p.pos?.[0] ?? 0, p.pos?.[1] ?? 0, p.pos?.[2] ?? 0);
    offsetVec.applyAxisAngle(new THREE.Vector3(0, 1, 0), localYaw);
    const lx = ox + offsetVec.x;
    const ly = oy + offsetVec.y;
    const lz = oz + offsetVec.z;

    const wx = t.position[0] + lx * cos + lz * sin;
    const wy = TILE_SURFACE_Y + ly;
    const wz = t.position[2] - lx * sin + lz * cos;

    partEuler.set(p.rot?.[0] ?? 0, p.rot?.[1] ?? 0, p.rot?.[2] ?? 0);
    partQuat.setFromEuler(partEuler).premultiply(tileQuat);
    partEuler.setFromQuaternion(partQuat);

    out.push({
      ...p,
      pos: [wx, wy, wz],
      rot: [partEuler.x, partEuler.y, partEuler.z],
    });
  }
}

function addPlinth(tileIndex: number, matte: ColoredPart[]): void {
  addTileParts(
    tileIndex,
    0,
    -0.02,
    0.96,
    [{ kind: 'box', args: [0.68, 0.05, 0.34], pos: [0, 0.025, 0], color: '#d6d3d1' }],
    matte,
  );
}

function buildCornerLandmarks(matte: ColoredPart[], accent: ColoredPart[]): void {
  // Tile 0: GO Golden Triumphal Arch on outer corner
  addTileParts(
    0,
    0.88,
    -0.02,
    0.88,
    [
      { kind: 'box', args: [0.64, 0.06, 0.36], pos: [0, 0.03, 0], color: '#e7e5e4' },
      { kind: 'box', args: [0.14, 0.42, 0.16], pos: [-0.2, 0.27, 0], color: '#fef3c7' },
      { kind: 'box', args: [0.14, 0.42, 0.16], pos: [0.2, 0.27, 0], color: '#fef3c7' },
      { kind: 'box', args: [0.58, 0.14, 0.2], pos: [0, 0.54, 0], color: '#fde68a' },
    ],
    matte,
    -Math.PI / 4,
  );
  addTileParts(
    0,
    0.88,
    -0.02,
    0.88,
    [
      { kind: 'box', args: [0.62, 0.05, 0.22], pos: [0, 0.63, 0], color: '#f59e0b' },
      { kind: 'octahedron', args: [0.09, 0], pos: [0, 0.74, 0], color: '#fbbf24' },
    ],
    accent,
    -Math.PI / 4,
  );

  // Tile 10: Jail corner concrete cell walls + orange trim
  addTileParts(
    10,
    0,
    0,
    0,
    [
      { kind: 'box', args: [0.64, 0.22, 0.06], pos: [0.34, 0.11, -0.62], color: '#64748b' },
      { kind: 'box', args: [0.06, 0.22, 0.64], pos: [0.63, 0.11, -0.32], color: '#64748b' },
      { kind: 'box', args: [0.66, 0.04, 0.08], pos: [0.34, 0.23, -0.62], color: '#f97316' },
      { kind: 'box', args: [0.08, 0.04, 0.66], pos: [0.63, 0.23, -0.32], color: '#f97316' },
    ],
    matte,
  );

  // Tile 20: Free Parking miniature classic red coupe car
  addTileParts(
    20,
    0.88,
    -0.02,
    0.88,
    [
      { kind: 'box', args: [0.6, 0.05, 0.42], pos: [0, 0.025, 0], color: '#cbd5e1' },
      { kind: 'box', args: [0.42, 0.1, 0.22], pos: [0, 0.12, 0], color: '#dc2626' },
      { kind: 'box', args: [0.22, 0.09, 0.18], pos: [-0.02, 0.21, 0], color: '#ef4444' },
      {
        kind: 'cylinder',
        args: [0.05, 0.05, 0.24, 8],
        pos: [-0.12, 0.08, 0],
        rot: [Math.PI / 2, 0, 0],
        color: '#1e293b',
      },
      {
        kind: 'cylinder',
        args: [0.05, 0.05, 0.24, 8],
        pos: [0.12, 0.08, 0],
        rot: [Math.PI / 2, 0, 0],
        color: '#1e293b',
      },
    ],
    matte,
    Math.PI / 4,
  );
  addTileParts(
    20,
    0.88,
    -0.02,
    0.88,
    [{ kind: 'box', args: [0.06, 0.04, 0.18], pos: [0.21, 0.13, 0], color: '#fde047' }],
    accent,
    Math.PI / 4,
  );

  // Tile 30: Go To Jail police beacon post with blue/red lamp
  addTileParts(
    30,
    0.86,
    -0.02,
    0.86,
    [
      { kind: 'cylinder', args: [0.16, 0.2, 0.06, 10], pos: [0, 0.03, 0], color: '#334155' },
      { kind: 'cylinder', args: [0.04, 0.05, 0.42, 8], pos: [0, 0.27, 0], color: '#1e293b' },
      { kind: 'box', args: [0.22, 0.05, 0.08], pos: [0, 0.49, 0], color: '#475569' },
    ],
    matte,
    -Math.PI / 4,
  );
  addTileParts(
    30,
    0.86,
    -0.02,
    0.86,
    [
      { kind: 'sphere', args: [0.06, 8, 6], pos: [-0.06, 0.55, 0], color: '#ef4444' },
      { kind: 'sphere', args: [0.06, 8, 6], pos: [0.06, 0.55, 0], color: '#3b82f6' },
    ],
    accent,
    -Math.PI / 4,
  );
}

function buildTrainParts(bodyColor: string): { matte: ColoredPart[]; accent: ColoredPart[] } {
  return {
    matte: [
      { kind: 'box', args: [0.54, 0.14, 0.18], pos: [0, 0.12, 0], color: bodyColor },
      { kind: 'box', args: [0.18, 0.1, 0.16], pos: [0.16, 0.22, 0], color: bodyColor },
      { kind: 'cylinder', args: [0.035, 0.045, 0.12, 8], pos: [-0.16, 0.24, 0], color: '#1e293b' },
    ],
    accent: [{ kind: 'box', args: [0.56, 0.03, 0.19], pos: [0, 0.14, 0], color: '#facc15' }],
  };
}

function buildPortParts(): { matte: ColoredPart[]; accent: ColoredPart[] } {
  return {
    matte: [
      { kind: 'box', args: [0.46, 0.1, 0.2], pos: [-0.06, 0.1, 0], color: '#0369a1' },
      { kind: 'box', args: [0.14, 0.1, 0.14], pos: [-0.16, 0.2, 0], color: '#f8fafc' },
      { kind: 'box', args: [0.06, 0.34, 0.06], pos: [0.22, 0.22, -0.04], color: '#ea580c' },
      {
        kind: 'box',
        args: [0.26, 0.04, 0.05],
        pos: [0.12, 0.37, -0.04],
        rot: [0, 0, 0.15],
        color: '#f97316',
      },
    ],
    accent: [{ kind: 'box', args: [0.14, 0.08, 0.14], pos: [0.02, 0.19, 0], color: '#eab308' }],
  };
}

function addLandmarkOnTiles(
  tileIndices: readonly number[],
  matteParts: ColoredPart[],
  accentParts: ColoredPart[],
  matte: ColoredPart[],
  accent: ColoredPart[],
): void {
  for (const idx of tileIndices) {
    addPlinth(idx, matte);
    if (matteParts.length > 0) addTileParts(idx, 0, 0.03, 0.96, matteParts, matte);
    if (accentParts.length > 0) addTileParts(idx, 0, 0.03, 0.96, accentParts, accent);
  }
}

function addTrainLandmark(
  tileIdx: number,
  bodyColor: string,
  matte: ColoredPart[],
  accent: ColoredPart[],
): void {
  const train = buildTrainParts(bodyColor);
  addLandmarkOnTiles([tileIdx], train.matte, train.accent, matte, accent);
}

function addPortLandmark(tileIdx: number, matte: ColoredPart[], accent: ColoredPart[]): void {
  const port = buildPortParts();
  addLandmarkOnTiles([tileIdx], port.matte, port.accent, matte, accent);
}

function buildVietnamLandmarks(matte: ColoredPart[], accent: ColoredPart[]): void {
  // Stations (5, 15, 25 trains; 35 Hai Phong Port)
  addTrainLandmark(5, '#15803d', matte, accent);
  addTrainLandmark(15, '#0284c7', matte, accent);
  addTrainLandmark(25, '#b91c1c', matte, accent);
  addPortLandmark(35, matte, accent);

  // Utilities: 12 EVN power pylon, 28 SAWACO water tower
  addLandmarkOnTiles(
    [12],
    [
      {
        kind: 'cone',
        args: [0.16, 0.56, 4],
        pos: [0, 0.28, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#64748b',
      },
      { kind: 'box', args: [0.42, 0.03, 0.04], pos: [0, 0.36, 0], color: '#475569' },
      { kind: 'box', args: [0.3, 0.03, 0.04], pos: [0, 0.46, 0], color: '#475569' },
    ],
    [
      { kind: 'sphere', args: [0.045, 6, 6], pos: [-0.2, 0.36, 0], color: '#facc15' },
      { kind: 'sphere', args: [0.045, 6, 6], pos: [0.2, 0.36, 0], color: '#facc15' },
    ],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [28],
    [
      { kind: 'cylinder', args: [0.05, 0.08, 0.28, 8], pos: [0, 0.14, 0], color: '#94a3b8' },
      { kind: 'cylinder', args: [0.17, 0.15, 0.18, 10], pos: [0, 0.34, 0], color: '#0284c7' },
      { kind: 'cone', args: [0.19, 0.1, 10], pos: [0, 0.48, 0], color: '#0369a1' },
    ],
    [],
    matte,
    accent,
  );

  // Brown (1 Sa Pa, 3 Da Lat): layered mountain peak & pine
  addLandmarkOnTiles(
    [1, 3],
    [
      { kind: 'cone', args: [0.22, 0.42, 6], pos: [-0.08, 0.21, 0], color: '#57534e' },
      { kind: 'cone', args: [0.11, 0.16, 6], pos: [-0.08, 0.35, 0], color: '#f8fafc' },
      { kind: 'cone', args: [0.12, 0.28, 7], pos: [0.16, 0.16, 0.03], color: '#15803d' },
      {
        kind: 'cylinder',
        args: [0.03, 0.03, 0.08, 6],
        pos: [0.16, 0.04, 0.03],
        color: '#78350f',
      },
    ],
    [],
    matte,
    accent,
  );

  // LightBlue (6 Hoi An, 8 Hue, 9 Can Tho): tiered ancient tile-roof house + warm lanterns
  addLandmarkOnTiles(
    [6, 8, 9],
    [
      { kind: 'box', args: [0.34, 0.18, 0.22], pos: [0, 0.09, 0], color: '#fef08a' },
      {
        kind: 'cone',
        args: [0.28, 0.14, 4],
        pos: [0, 0.25, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#b45309',
      },
      {
        kind: 'cone',
        args: [0.2, 0.12, 4],
        pos: [0, 0.35, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#9a3412',
      },
    ],
    [
      { kind: 'sphere', args: [0.04, 6, 6], pos: [-0.18, 0.18, 0.1], color: '#f97316' },
      { kind: 'sphere', args: [0.04, 6, 6], pos: [0.18, 0.18, 0.1], color: '#ef4444' },
    ],
    matte,
    accent,
  );

  // Pink (11 Nha Trang, 13 Quy Nhon, 14 Phu Quoc): curved palm + sailboat
  addLandmarkOnTiles(
    [11, 13, 14],
    [
      {
        kind: 'cylinder',
        args: [0.025, 0.04, 0.3, 6],
        pos: [-0.16, 0.15, 0],
        rot: [0, 0, -0.2],
        color: '#78350f',
      },
      { kind: 'cone', args: [0.16, 0.08, 6], pos: [-0.12, 0.31, 0], color: '#16a34a' },
      { kind: 'box', args: [0.26, 0.06, 0.12], pos: [0.12, 0.05, 0], color: '#0ea5e9' },
      { kind: 'cone', args: [0.1, 0.24, 4], pos: [0.12, 0.19, 0], color: '#f8fafc' },
    ],
    [],
    matte,
    accent,
  );

  // Orange (16 Hai Phong, 18 Vinh, 19 BMT): red lighthouse / stilt roof
  addLandmarkOnTiles(
    [16, 18],
    [
      { kind: 'cylinder', args: [0.08, 0.12, 0.2, 8], pos: [0, 0.1, 0], color: '#dc2626' },
      { kind: 'cylinder', args: [0.06, 0.08, 0.18, 8], pos: [0, 0.28, 0], color: '#f8fafc' },
      { kind: 'cone', args: [0.08, 0.1, 8], pos: [0, 0.45, 0], color: '#b91c1c' },
    ],
    [{ kind: 'cylinder', args: [0.055, 0.055, 0.06, 8], pos: [0, 0.39, 0], color: '#fde047' }],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [19],
    [
      { kind: 'box', args: [0.28, 0.14, 0.18], pos: [0, 0.12, 0], color: '#92400e' },
      {
        kind: 'cone',
        args: [0.24, 0.32, 4],
        pos: [0, 0.34, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#78350f',
      },
    ],
    [],
    matte,
    accent,
  );

  // Red (21 Da Nang, 23 Dragon Bridge, 24 Ba Na Hills): Golden undulating Dragon Bridge arch!
  addLandmarkOnTiles(
    [21, 23, 24],
    [{ kind: 'box', args: [0.56, 0.05, 0.16], pos: [0, 0.08, 0], color: '#475569' }],
    [
      {
        kind: 'torus',
        args: [0.14, 0.032, 6, 12],
        pos: [-0.14, 0.12, 0],
        rot: [0, 0, 0],
        color: '#f59e0b',
      },
      {
        kind: 'torus',
        args: [0.14, 0.032, 6, 12],
        pos: [0.14, 0.12, 0],
        rot: [0, 0, 0],
        color: '#fbbf24',
      },
      {
        kind: 'cone',
        args: [0.06, 0.14, 6],
        pos: [0.28, 0.22, 0],
        rot: [0, 0, -0.8],
        color: '#facc15',
      },
    ],
    matte,
    accent,
  );

  // Yellow (26 Cau Giay, 27 Hoan Kiem, 29 Ho Tay): golden lotus spire / heritage clock tower
  addLandmarkOnTiles(
    [26, 27, 29],
    [
      { kind: 'box', args: [0.24, 0.14, 0.24], pos: [0, 0.07, 0], color: '#fef3c7' },
      { kind: 'box', args: [0.16, 0.2, 0.16], pos: [0, 0.24, 0], color: '#fde68a' },
    ],
    [
      { kind: 'cone', args: [0.14, 0.16, 6], pos: [0, 0.42, 0], color: '#eab308' },
      { kind: 'octahedron', args: [0.06, 0], pos: [0, 0.54, 0], color: '#facc15' },
    ],
    matte,
    accent,
  );

  // Green (31 Q3, 32 Thu Duc, 34 PMH): modern emerald high-rises
  addLandmarkOnTiles(
    [31, 32, 34],
    [
      { kind: 'box', args: [0.18, 0.42, 0.18], pos: [-0.1, 0.21, 0], color: '#059669' },
      { kind: 'box', args: [0.16, 0.3, 0.16], pos: [0.12, 0.15, 0.02], color: '#10b981' },
    ],
    [{ kind: 'box', args: [0.19, 0.04, 0.19], pos: [-0.1, 0.43, 0], color: '#6ee7b7' }],
    matte,
    accent,
  );

  // DarkBlue (37 Thu Thiem, 39 Nguyen Hue): Landmark 81 / Bitexco-inspired skyscraper with glowing crown!
  addLandmarkOnTiles(
    [37, 39],
    [
      { kind: 'box', args: [0.22, 0.32, 0.22], pos: [0, 0.16, 0], color: '#1e3a8a' },
      { kind: 'box', args: [0.15, 0.5, 0.15], pos: [0, 0.25, 0], color: '#1d4ed8' },
      { kind: 'box', args: [0.09, 0.66, 0.09], pos: [0, 0.33, 0], color: '#3b82f6' },
    ],
    [
      { kind: 'cylinder', args: [0.015, 0.03, 0.18, 6], pos: [0, 0.74, 0], color: '#fbbf24' },
      { kind: 'sphere', args: [0.05, 6, 6], pos: [0, 0.84, 0], color: '#fde047' },
    ],
    matte,
    accent,
  );
}

function buildInternationalLandmarks(matte: ColoredPart[], accent: ColoredPart[]): void {
  // Stations: 5 Grand Central (train), 15 Changi Hub (jet), 25 Eurostar (train), 35 Port Rotterdam (cargo vessel)
  addTrainLandmark(5, '#1e293b', matte, accent);
  addTrainLandmark(25, '#2563eb', matte, accent);

  // 15 Changi Hub: Jet airplane
  addLandmarkOnTiles(
    [15],
    [
      {
        kind: 'cylinder',
        args: [0.05, 0.05, 0.44, 8],
        pos: [0, 0.18, 0],
        rot: [0, 0, Math.PI / 2],
        color: '#f8fafc',
      },
      { kind: 'box', args: [0.14, 0.025, 0.42], pos: [0, 0.18, 0], color: '#38bdf8' },
      { kind: 'box', args: [0.08, 0.12, 0.03], pos: [-0.18, 0.24, 0], color: '#0284c7' },
    ],
    [],
    matte,
    accent,
  );

  // 35 Port Rotterdam
  addPortLandmark(35, matte, accent);

  // Utilities: 12 Solar Grid, 28 Hydro Water Tower
  addLandmarkOnTiles(
    [12],
    [
      {
        kind: 'box',
        args: [0.22, 0.03, 0.18],
        pos: [-0.14, 0.12, 0],
        rot: [0.45, 0, 0],
        color: '#1e3a8a',
      },
      {
        kind: 'box',
        args: [0.22, 0.03, 0.18],
        pos: [0.14, 0.12, 0],
        rot: [0.45, 0, 0],
        color: '#1d4ed8',
      },
    ],
    [{ kind: 'box', args: [0.48, 0.015, 0.02], pos: [0, 0.13, 0], color: '#93c5fd' }],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [28],
    [
      { kind: 'cylinder', args: [0.05, 0.08, 0.26, 8], pos: [0, 0.13, 0], color: '#94a3b8' },
      { kind: 'sphere', args: [0.16, 10, 8], pos: [0, 0.34, 0], color: '#0ea5e9' },
    ],
    [],
    matte,
    accent,
  );

  // Brown (1 Cairo, 3 Athens): Golden pyramid + Doric columns
  addLandmarkOnTiles(
    [1],
    [],
    [
      {
        kind: 'cone',
        args: [0.28, 0.36, 4],
        pos: [0, 0.18, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#d97706',
      },
    ],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [3],
    [
      { kind: 'box', args: [0.44, 0.06, 0.22], pos: [0, 0.03, 0], color: '#e2e8f0' },
      { kind: 'cylinder', args: [0.03, 0.035, 0.24, 8], pos: [-0.15, 0.18, 0], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.03, 0.035, 0.24, 8], pos: [0, 0.18, 0], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.03, 0.035, 0.24, 8], pos: [0.15, 0.18, 0], color: '#f8fafc' },
      {
        kind: 'cone',
        args: [0.28, 0.1, 4],
        pos: [0, 0.34, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#cbd5e1',
      },
    ],
    [],
    matte,
    accent,
  );

  // LightBlue (6 Lisbon, 8 Prague, 9 Vienna): terracotta dome + tram
  addLandmarkOnTiles(
    [6, 8, 9],
    [
      { kind: 'cylinder', args: [0.14, 0.16, 0.22, 10], pos: [-0.08, 0.11, 0], color: '#fef3c7' },
      { kind: 'sphere', args: [0.14, 10, 6], pos: [-0.08, 0.24, 0], color: '#c2410c' },
      { kind: 'box', args: [0.2, 0.12, 0.12], pos: [0.15, 0.08, 0.03], color: '#eab308' },
    ],
    [],
    matte,
    accent,
  );

  // Pink (11 Seoul, 13 Sydney, 14 Toronto): sail-shell Opera silhouette & tower
  addLandmarkOnTiles(
    [11, 14],
    [
      { kind: 'cylinder', args: [0.04, 0.06, 0.42, 8], pos: [0, 0.21, 0], color: '#94a3b8' },
      { kind: 'cylinder', args: [0.12, 0.12, 0.06, 10], pos: [0, 0.36, 0], color: '#ec4899' },
    ],
    [],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [13],
    [
      {
        kind: 'cone',
        args: [0.14, 0.26, 6],
        pos: [-0.12, 0.13, 0],
        rot: [0, 0, -0.35],
        color: '#f8fafc',
      },
      {
        kind: 'cone',
        args: [0.12, 0.22, 6],
        pos: [0.06, 0.11, 0],
        rot: [0, 0, -0.3],
        color: '#e2e8f0',
      },
    ],
    [],
    matte,
    accent,
  );

  // Orange (16 Amsterdam, 18 Rome, 19 Madrid): canal gable house & colosseum arch
  addLandmarkOnTiles(
    [16, 19],
    [
      { kind: 'box', args: [0.22, 0.28, 0.18], pos: [-0.1, 0.14, 0], color: '#b91c1c' },
      {
        kind: 'cone',
        args: [0.16, 0.14, 4],
        pos: [-0.1, 0.34, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#1e293b',
      },
      { kind: 'box', args: [0.2, 0.22, 0.16], pos: [0.12, 0.11, 0], color: '#ea580c' },
    ],
    [],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [18],
    [
      { kind: 'cylinder', args: [0.2, 0.22, 0.22, 12], pos: [0, 0.11, 0], color: '#e7e5e4' },
      { kind: 'cylinder', args: [0.15, 0.15, 0.24, 10], pos: [0, 0.12, 0], color: '#78716c' },
    ],
    [],
    matte,
    accent,
  );

  // Red (21 Berlin, 23 Singapore, 24 Zurich): Marina Bay skypark silhouette
  addLandmarkOnTiles(
    [21, 23, 24],
    [
      { kind: 'box', args: [0.09, 0.34, 0.12], pos: [-0.16, 0.17, 0], color: '#94a3b8' },
      { kind: 'box', args: [0.09, 0.34, 0.12], pos: [0, 0.17, 0], color: '#cbd5e1' },
      { kind: 'box', args: [0.09, 0.34, 0.12], pos: [0.16, 0.17, 0], color: '#94a3b8' },
    ],
    [{ kind: 'box', args: [0.54, 0.05, 0.16], pos: [0, 0.36, 0], color: '#ef4444' }],
    matte,
    accent,
  );

  // Yellow (26 Paris, 27 London, 29 Milan): Eiffel Tower lattice cone + Big Ben clock tower
  addLandmarkOnTiles(
    [26],
    [],
    [
      {
        kind: 'cone',
        args: [0.18, 0.56, 4],
        pos: [0, 0.28, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#b45309',
      },
    ],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [27, 29],
    [
      { kind: 'box', args: [0.16, 0.44, 0.16], pos: [0, 0.22, 0], color: '#d97706' },
      {
        kind: 'cone',
        args: [0.14, 0.18, 4],
        pos: [0, 0.52, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#334155',
      },
    ],
    [{ kind: 'sphere', args: [0.055, 8, 6], pos: [0, 0.38, 0.07], color: '#fef08a' }],
    matte,
    accent,
  );

  // Green (31 Dubai, 32 Hong Kong, 34 Shanghai): tiered spire skyscraper
  addLandmarkOnTiles(
    [31, 32, 34],
    [
      { kind: 'cylinder', args: [0.12, 0.16, 0.26, 8], pos: [0, 0.13, 0], color: '#0f766e' },
      { kind: 'cylinder', args: [0.08, 0.11, 0.24, 8], pos: [0, 0.36, 0], color: '#14b8a6' },
    ],
    [{ kind: 'cone', args: [0.06, 0.24, 8], pos: [0, 0.58, 0], color: '#99f6e4' }],
    matte,
    accent,
  );

  // DarkBlue (37 Tokyo, 39 New York): Red Torii gate + Empire State art-deco skyscraper
  addLandmarkOnTiles(
    [37],
    [
      { kind: 'cylinder', args: [0.035, 0.04, 0.38, 8], pos: [-0.14, 0.19, 0], color: '#dc2626' },
      { kind: 'cylinder', args: [0.035, 0.04, 0.38, 8], pos: [0.14, 0.19, 0], color: '#dc2626' },
      { kind: 'box', args: [0.46, 0.05, 0.08], pos: [0, 0.38, 0], color: '#b91c1c' },
      { kind: 'box', args: [0.36, 0.04, 0.06], pos: [0, 0.29, 0], color: '#dc2626' },
    ],
    [],
    matte,
    accent,
  );
  addLandmarkOnTiles(
    [39],
    [
      { kind: 'box', args: [0.24, 0.3, 0.22], pos: [0, 0.15, 0], color: '#334155' },
      { kind: 'box', args: [0.16, 0.5, 0.16], pos: [0, 0.25, 0], color: '#475569' },
    ],
    [{ kind: 'cylinder', args: [0.02, 0.05, 0.24, 8], pos: [0, 0.62, 0], color: '#fbbf24' }],
    matte,
    accent,
  );
}

export function LandmarksLayer({ mapId }: LandmarksLayerProps) {
  const { matteGeo, accentGeo } = useMemo(() => {
    const matte: ColoredPart[] = [];
    const accent: ColoredPart[] = [];

    buildCornerLandmarks(matte, accent);
    if (mapId === 'vietnam') {
      buildVietnamLandmarks(matte, accent);
    } else {
      buildInternationalLandmarks(matte, accent);
    }

    return {
      matteGeo: mergeColoredParts(matte),
      accentGeo: mergeColoredParts(accent),
    };
  }, [mapId]);

  useEffect(() => {
    return () => {
      matteGeo.dispose();
      accentGeo.dispose();
    };
  }, [matteGeo, accentGeo]);

  return (
    <group>
      <mesh geometry={matteGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.55} metalness={0.08} />
      </mesh>
      <mesh geometry={accentGeo} castShadow>
        <meshStandardMaterial
          vertexColors
          roughness={0.22}
          metalness={0.75}
          emissive="#f59e0b"
          emissiveIntensity={0.18}
        />
      </mesh>
    </group>
  );
}
