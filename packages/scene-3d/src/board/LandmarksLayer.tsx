import type { MapId } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { buildInternationalTransitLandmarks } from './_internal/internationalTransitLandmarks';
import { optimizeLandmarkGroup } from './_internal/landmarkBatcherGen2';
import { addTileParts, BRASS, type LandmarkBuckets } from './_internal/landmarkHelpers';
import {
  createLandmarkMaterials,
  disposeLandmarkGeometries,
  disposeLandmarkMaterials,
  type LandmarkAnimRig,
  type LandmarkMaterials,
} from './_internal/landmarkMaterialsGen2';
import { buildVietnamLandmarksGen2 } from './_internal/vietnamLandmarksGen2';
import { buildVietnamTransitLandmarks } from './_internal/vietnamTransitLandmarks';
import { buildWorldLandmarksGen2 } from './_internal/worldLandmarksGen2';
import { mergeColoredParts } from './geometryUtils';

interface LandmarksLayerProps {
  mapId: MapId;
}

function buildCornerLandmarks(b: LandmarkBuckets): void {
  // Tile 0: GO Grand Golden Triumphal Arch
  addTileParts(
    0,
    0.88,
    -0.02,
    0.88,
    [
      { kind: 'box', args: [0.72, 0.045, 0.4], pos: [0, 0.022, 0], color: '#cbd5e1' },
      { kind: 'box', args: [0.64, 0.04, 0.34], pos: [0, 0.06, 0], color: '#f5efe0' },
      { kind: 'box', args: [0.16, 0.44, 0.18], pos: [-0.21, 0.29, 0], color: '#fef3c7' },
      { kind: 'box', args: [0.16, 0.44, 0.18], pos: [0.21, 0.29, 0], color: '#fef3c7' },
      { kind: 'cylinder', args: [0.03, 0.035, 0.4, 8], pos: [-0.27, 0.28, 0.09], color: '#f5efe0' },
      { kind: 'cylinder', args: [0.03, 0.035, 0.4, 8], pos: [0.27, 0.28, 0.09], color: '#f5efe0' },
      { kind: 'box', args: [0.62, 0.14, 0.22], pos: [0, 0.56, 0], color: '#fde68a' },
      { kind: 'box', args: [0.44, 0.07, 0.18], pos: [0, 0.66, 0], color: '#fef3c7' },
    ],
    b.matte,
    -Math.PI / 4,
  );
  addTileParts(
    0,
    0.88,
    -0.02,
    0.88,
    [{ kind: 'box', args: [0.66, 0.035, 0.24], pos: [0, 0.635, 0], color: BRASS }],
    b.accent,
    -Math.PI / 4,
  );
  addTileParts(
    0,
    0.88,
    -0.02,
    0.88,
    [{ kind: 'octahedron', args: [0.095, 0], pos: [0, 0.77, 0], color: '#fde047' }],
    b.emissive,
    -Math.PI / 4,
  );

  // Tile 10: Jail fortress corner walls with 3D iron prison bars
  addTileParts(
    10,
    0,
    0,
    0,
    [
      { kind: 'box', args: [0.66, 0.22, 0.07], pos: [0.34, 0.11, -0.62], color: '#64748b' },
      { kind: 'box', args: [0.07, 0.22, 0.66], pos: [0.63, 0.11, -0.32], color: '#64748b' },
      { kind: 'box', args: [0.68, 0.04, 0.09], pos: [0.34, 0.23, -0.62], color: '#ea580c' },
      { kind: 'box', args: [0.09, 0.04, 0.68], pos: [0.63, 0.23, -0.32], color: '#ea580c' },
      { kind: 'box', args: [0.11, 0.28, 0.11], pos: [0.63, 0.14, -0.62], color: '#475569' },
      // 3D Iron bars framing the cell front
      {
        kind: 'cylinder',
        args: [0.014, 0.014, 0.24, 6],
        pos: [0.14, 0.12, -0.02],
        color: '#334155',
      },
      {
        kind: 'cylinder',
        args: [0.014, 0.014, 0.24, 6],
        pos: [0.34, 0.12, -0.02],
        color: '#334155',
      },
      {
        kind: 'cylinder',
        args: [0.014, 0.014, 0.24, 6],
        pos: [0.54, 0.12, -0.02],
        color: '#334155',
      },
      { kind: 'box', args: [0.5, 0.024, 0.028], pos: [0.34, 0.23, -0.02], color: '#1e293b' },
    ],
    b.matte,
  );

  // Tile 20: Free Parking miniature vintage red roadster
  addTileParts(
    20,
    0.88,
    -0.02,
    0.88,
    [
      { kind: 'box', args: [0.64, 0.05, 0.44], pos: [0, 0.025, 0], color: '#cbd5e1' },
      { kind: 'box', args: [0.44, 0.095, 0.22], pos: [0, 0.12, 0], color: '#dc2626' },
      { kind: 'box', args: [0.22, 0.09, 0.18], pos: [-0.04, 0.205, 0], color: '#ef4444' },
      { kind: 'box', args: [0.025, 0.06, 0.16], pos: [0.07, 0.2, 0], color: '#bae6fd' },
      {
        kind: 'cylinder',
        args: [0.052, 0.052, 0.25, 10],
        pos: [-0.13, 0.085, 0],
        rot: [Math.PI / 2, 0, 0],
        color: '#1e293b',
      },
      {
        kind: 'cylinder',
        args: [0.052, 0.052, 0.25, 10],
        pos: [0.13, 0.085, 0],
        rot: [Math.PI / 2, 0, 0],
        color: '#1e293b',
      },
    ],
    b.matte,
    Math.PI / 4,
  );
  addTileParts(
    20,
    0.88,
    -0.02,
    0.88,
    [
      {
        kind: 'cylinder',
        args: [0.024, 0.024, 0.26, 8],
        pos: [-0.13, 0.085, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
      {
        kind: 'cylinder',
        args: [0.024, 0.024, 0.26, 8],
        pos: [0.13, 0.085, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b.accent,
    Math.PI / 4,
  );
  addTileParts(
    20,
    0.88,
    -0.02,
    0.88,
    [{ kind: 'box', args: [0.04, 0.045, 0.19], pos: [0.225, 0.125, 0], color: '#fef08a' }],
    b.emissive,
    Math.PI / 4,
  );

  // Tile 30: Go To Jail police beacon lantern post
  addTileParts(
    30,
    0.86,
    -0.02,
    0.86,
    [
      { kind: 'cylinder', args: [0.17, 0.21, 0.06, 12], pos: [0, 0.03, 0], color: '#334155' },
      { kind: 'cylinder', args: [0.035, 0.052, 0.44, 10], pos: [0, 0.28, 0], color: '#1e293b' },
      { kind: 'box', args: [0.24, 0.048, 0.085], pos: [0, 0.51, 0], color: '#475569' },
    ],
    b.matte,
    -Math.PI / 4,
  );
  addTileParts(
    30,
    0.86,
    -0.02,
    0.86,
    [
      {
        kind: 'torus',
        args: [0.055, 0.014, 6, 12],
        pos: [0, 0.47, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b.accent,
    -Math.PI / 4,
  );
  addTileParts(
    30,
    0.86,
    -0.02,
    0.86,
    [
      { kind: 'sphere', args: [0.058, 10, 8], pos: [-0.065, 0.57, 0], color: '#ef4444' },
      { kind: 'sphere', args: [0.058, 10, 8], pos: [0.065, 0.57, 0], color: '#3b82f6' },
    ],
    b.emissive,
    -Math.PI / 4,
  );
}

const _haloMat4 = new THREE.Matrix4();
const _haloScale = new THREE.Vector3();

function tickLandmarkAnim(
  anim: LandmarkAnimRig,
  elapsed: number,
  delta: number,
  cameraQuat: THREE.Quaternion,
): void {
  if (anim.haloMesh && anim.haloItems) {
    for (let i = 0; i < anim.haloItems.length; i++) {
      const h = anim.haloItems[i]!;
      const s = h.baseScale * (1 + Math.sin(elapsed * 2.4 + h.phase) * 0.12);
      _haloScale.set(s, s, s);
      _haloMat4.compose(h.pos, cameraQuat, _haloScale);
      anim.haloMesh.setMatrixAt(i, _haloMat4);
    }
    anim.haloMesh.instanceMatrix.needsUpdate = true;
  }
  for (const fl of anim.flames) {
    const s = 1 + Math.sin(elapsed * 6.5) * 0.09;
    fl.scale.set(s, 1 + Math.cos(elapsed * 7.2) * 0.14, s);
  }
  for (const obj of anim.spinners) {
    obj.rotation.z -= delta * 0.9;
  }
}

const TRANSIT_LANDMARK_BUILDERS: Record<MapId, (b: LandmarkBuckets) => void> = {
  vietnam: buildVietnamTransitLandmarks,
  international: buildInternationalTransitLandmarks,
};

const STREET_LANDMARK_BUILDERS: Record<
  MapId,
  (mats: LandmarkMaterials, anim: LandmarkAnimRig) => THREE.Group
> = {
  vietnam: buildVietnamLandmarksGen2,
  international: buildWorldLandmarksGen2,
};

/** 44/44 unique 3D architectural landmarks per map with batched Gen-2 procedural PBR meshes. */
export function LandmarksLayer({ mapId }: LandmarksLayerProps) {
  const mats = useMemo(() => createLandmarkMaterials(), []);

  useEffect(() => {
    return () => {
      disposeLandmarkMaterials(mats);
    };
  }, [mats]);

  const { gen2Group, anim } = useMemo(() => {
    const b: LandmarkBuckets = { matte: [], accent: [], emissive: [] };
    buildCornerLandmarks(b);
    TRANSIT_LANDMARK_BUILDERS[mapId](b);

    const landmarkAnim: LandmarkAnimRig = { halos: [], flames: [], spinners: [] };
    const rawStreetGroup = STREET_LANDMARK_BUILDERS[mapId](mats, landmarkAnim);
    const streetGroup = optimizeLandmarkGroup(rawStreetGroup, mats, landmarkAnim, {
      matte: mergeColoredParts(b.matte),
      accent: mergeColoredParts(b.accent),
      emissive: mergeColoredParts(b.emissive),
    });

    return {
      gen2Group: streetGroup,
      anim: landmarkAnim,
    };
  }, [mapId, mats]);

  useFrame((state, delta) => {
    tickLandmarkAnim(anim, state.clock.elapsedTime, delta, state.camera.quaternion);
  });

  useEffect(() => {
    return () => {
      disposeLandmarkGeometries(gen2Group, mats.haloGeo);
    };
  }, [gen2Group, mats]);

  return <primitive object={gen2Group} />;
}
