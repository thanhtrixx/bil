import type { MapId } from '@bil/engine';
import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface StudioPanelSpec {
  pos: [number, number, number];
  rot: [number, number, number];
  size: [number, number];
  color: string;
  intensity: number;
}

interface LightingPalette {
  envBg: string;
  envIntensity: number;
  bgHex: string;
  hemiSky: string;
  hemiGround: string;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  poolColor: string;
  poolIntensity: number;
}

const LIGHTING_PALETTE: Record<MapId, LightingPalette> = {
  vietnam: {
    envBg: '#17110c',
    envIntensity: 0.48,
    bgHex: '#140f0b',
    hemiSky: '#ffefd1',
    hemiGround: '#241a12',
    keyColor: '#ffebc8',
    keyIntensity: 1.65,
    rimColor: '#86efac',
    rimIntensity: 0.4,
    poolColor: '#ffe0a3',
    poolIntensity: 2.4,
  },
  international: {
    envBg: '#101520',
    envIntensity: 0.54,
    bgHex: '#0f141c',
    hemiSky: '#f1f5f9',
    hemiGround: '#182230',
    keyColor: '#fff5e6',
    keyIntensity: 1.72,
    rimColor: '#93c5fd',
    rimIntensity: 0.48,
    poolColor: '#e0f2fe',
    poolIntensity: 2.1,
  },
};

const STUDIO_PANELS: Record<MapId, readonly StudioPanelSpec[]> = {
  vietnam: [
    { pos: [0, 8, 0], rot: [Math.PI / 2, 0, 0], size: [11, 11], color: '#fff2d6', intensity: 1.9 },
    { pos: [9, 5, 6], rot: [0, -Math.PI / 3, 0], size: [8, 6], color: '#ffd596', intensity: 1.85 },
    { pos: [-9, 4, -5], rot: [0, Math.PI / 3, 0], size: [9, 5], color: '#a7e8cf', intensity: 1.0 },
    { pos: [0, 3, -10], rot: [0, 0, 0], size: [10, 4], color: '#f3c677', intensity: 1.25 },
    {
      pos: [0, -6, 0],
      rot: [-Math.PI / 2, 0, 0],
      size: [18, 18],
      color: '#102b20',
      intensity: 0.45,
    },
  ],
  international: [
    { pos: [0, 8, 0], rot: [Math.PI / 2, 0, 0], size: [11, 11], color: '#f8fafc', intensity: 2.0 },
    { pos: [9, 5, 6], rot: [0, -Math.PI / 3, 0], size: [8, 6], color: '#ffedd5', intensity: 1.75 },
    { pos: [-9, 4, -5], rot: [0, Math.PI / 3, 0], size: [9, 5], color: '#93c5fd', intensity: 1.25 },
    { pos: [0, 3, -10], rot: [0, 0, 0], size: [10, 4], color: '#e2e8f0', intensity: 1.15 },
    {
      pos: [0, -6, 0],
      rot: [-Math.PI / 2, 0, 0],
      size: [18, 18],
      color: '#112922',
      intensity: 0.45,
    },
  ],
};

function createStudioEnvironment(
  pmrem: THREE.PMREMGenerator,
  mapId: MapId,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(LIGHTING_PALETTE[mapId].envBg);

  const disposables: { dispose: () => void }[] = [];
  for (const panel of STUDIO_PANELS[mapId]) {
    const geo = new THREE.PlaneGeometry(panel.size[0], panel.size[1]);
    const color = new THREE.Color(panel.color).multiplyScalar(panel.intensity);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(panel.pos[0], panel.pos[1], panel.pos[2]);
    mesh.rotation.set(panel.rot[0], panel.rot[1], panel.rot[2]);
    envScene.add(mesh);
    disposables.push(geo, mat);
  }

  const envRT = pmrem.fromScene(envScene, 0.04);
  for (const item of disposables) item.dispose();
  return envRT;
}

/** Studio lighting rig with map-tuned atmosphere, procedural PMREM IBL, and high-tier center spotlight pool. */
export function LightingRig({
  shadows,
  shadowMapSize,
  mapId,
  enableIbl,
  enableAtmosphere,
}: {
  shadows: boolean;
  shadowMapSize: number;
  mapId: MapId;
  enableIbl: boolean;
  enableAtmosphere: boolean;
}) {
  const { gl, scene, invalidate } = useThree();
  const pmremRef = useRef<THREE.PMREMGenerator | null>(null);
  const envCacheRef = useRef<Map<MapId, THREE.WebGLRenderTarget>>(new Map());
  const palette = LIGHTING_PALETTE[mapId];

  useEffect(() => {
    if (!enableIbl) return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const cache = envCacheRef.current;
    pmremRef.current = pmrem;
    return () => {
      scene.environment = null;
      for (const rt of cache.values()) rt.dispose();
      cache.clear();
      pmrem.dispose();
      if (pmremRef.current === pmrem) pmremRef.current = null;
    };
  }, [gl, scene, enableIbl]);

  useEffect(() => {
    if (!enableIbl || !pmremRef.current) {
      scene.environment = null;
      invalidate();
      return;
    }

    let envRT = envCacheRef.current.get(mapId);
    if (!envRT) {
      envRT = createStudioEnvironment(pmremRef.current, mapId);
      envCacheRef.current.set(mapId, envRT);
    }
    scene.environment = envRT.texture;
    scene.environmentIntensity = palette.envIntensity;
    invalidate();
  }, [scene, mapId, enableIbl, palette.envIntensity, invalidate]);

  return (
    <>
      <color attach="background" args={[palette.bgHex]} />
      <fog attach="fog" args={[palette.bgHex, 24, 46]} />

      <hemisphereLight args={[palette.hemiSky, palette.hemiGround, enableIbl ? 0.42 : 0.88]} />

      <directionalLight
        position={[9, 14, 10]}
        intensity={palette.keyIntensity}
        color={palette.keyColor}
        castShadow={shadows}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={8.5}
        shadow-camera-bottom={-8.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={3}
      />

      <directionalLight
        position={[-10, 8, -8]}
        intensity={palette.rimIntensity}
        color={palette.rimColor}
      />

      {enableAtmosphere && (
        <pointLight
          position={[0, 4.8, 0.5]}
          intensity={palette.poolIntensity}
          distance={13}
          decay={2}
          color={palette.poolColor}
        />
      )}
    </>
  );
}
