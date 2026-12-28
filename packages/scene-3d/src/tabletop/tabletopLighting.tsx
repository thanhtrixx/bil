import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** Lighting and atmosphere theme identifier for shared 3D tabletop stages. */
export type TabletopThemeId =
  'vietnam' | 'international' | 'crimson' | 'emerald' | 'midnight' | 'amber';

/** Studio panel specification used to bake procedural PMREM reflections. */
interface TabletopStudioPanelSpec {
  pos: [number, number, number];
  rot: [number, number, number];
  size: [number, number];
  color: string;
  intensity: number;
}

/** Palette configuration driving studio environment reflections, fog, sky, key, rim, and pool lights. */
export interface TabletopLightingPalette {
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

/** Canonical lighting palettes per TabletopThemeId (vietnam and international match Monopoly snapshots exactly). */
export const TABLETOP_LIGHTING_PALETTES: Record<TabletopThemeId, TabletopLightingPalette> = {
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
  crimson: {
    envBg: '#230d0b',
    envIntensity: 0.55,
    bgHex: '#190807',
    hemiSky: '#ffe8c2',
    hemiGround: '#2b0d0a',
    keyColor: '#ffe7ba',
    keyIntensity: 1.78,
    rimColor: '#fbbf24',
    rimIntensity: 0.52,
    poolColor: '#ffd796',
    poolIntensity: 2.8,
  },
  emerald: {
    envBg: '#0c1b15',
    envIntensity: 0.5,
    bgHex: '#08140f',
    hemiSky: '#e8fdf2',
    hemiGround: '#10241b',
    keyColor: '#fff4de',
    keyIntensity: 1.68,
    rimColor: '#6ee7b7',
    rimIntensity: 0.44,
    poolColor: '#fef3c7',
    poolIntensity: 2.2,
  },
  midnight: {
    envBg: '#0d1322',
    envIntensity: 0.56,
    bgHex: '#080c18',
    hemiSky: '#dbeafe',
    hemiGround: '#111827',
    keyColor: '#f8fafc',
    keyIntensity: 1.75,
    rimColor: '#60a5fa',
    rimIntensity: 0.54,
    poolColor: '#bae6fd',
    poolIntensity: 2.2,
  },
  amber: {
    envBg: '#1d140a',
    envIntensity: 0.52,
    bgHex: '#140d06',
    hemiSky: '#fef3c7',
    hemiGround: '#2a1a0d',
    keyColor: '#fde68a',
    keyIntensity: 1.74,
    rimColor: '#fdba74',
    rimIntensity: 0.46,
    poolColor: '#fde68a',
    poolIntensity: 2.5,
  },
};

const TABLETOP_STUDIO_PANELS: Record<TabletopThemeId, readonly TabletopStudioPanelSpec[]> = {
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
  crimson: [
    { pos: [0, 8, 0], rot: [Math.PI / 2, 0, 0], size: [12, 12], color: '#fff1d0', intensity: 2.05 },
    { pos: [9, 5, 6], rot: [0, -Math.PI / 3, 0], size: [8, 6], color: '#fcd34d', intensity: 1.85 },
    { pos: [-9, 4, -4], rot: [0, Math.PI / 3, 0], size: [8, 5], color: '#fda4af', intensity: 1.1 },
    { pos: [0, 3, -10], rot: [0, 0, 0], size: [10, 4], color: '#fbbf24', intensity: 1.4 },
    {
      pos: [0, -6, 0],
      rot: [-Math.PI / 2, 0, 0],
      size: [18, 18],
      color: '#450a0a',
      intensity: 0.55,
    },
  ],
  emerald: [
    { pos: [0, 8, 0], rot: [Math.PI / 2, 0, 0], size: [11, 11], color: '#f0fdf4', intensity: 1.95 },
    { pos: [9, 5, 6], rot: [0, -Math.PI / 3, 0], size: [8, 6], color: '#fde68a', intensity: 1.65 },
    { pos: [-9, 4, -5], rot: [0, Math.PI / 3, 0], size: [9, 5], color: '#6ee7b7', intensity: 1.2 },
    { pos: [0, 3, -10], rot: [0, 0, 0], size: [10, 4], color: '#fef3c7', intensity: 1.15 },
    {
      pos: [0, -6, 0],
      rot: [-Math.PI / 2, 0, 0],
      size: [18, 18],
      color: '#064e3b',
      intensity: 0.5,
    },
  ],
  midnight: [
    { pos: [0, 8, 0], rot: [Math.PI / 2, 0, 0], size: [11, 11], color: '#eff6ff', intensity: 2.0 },
    { pos: [9, 5, 6], rot: [0, -Math.PI / 3, 0], size: [8, 6], color: '#e0f2fe', intensity: 1.7 },
    { pos: [-9, 4, -5], rot: [0, Math.PI / 3, 0], size: [9, 5], color: '#60a5fa', intensity: 1.3 },
    { pos: [0, 3, -10], rot: [0, 0, 0], size: [10, 4], color: '#c7d2fe', intensity: 1.1 },
    {
      pos: [0, -6, 0],
      rot: [-Math.PI / 2, 0, 0],
      size: [18, 18],
      color: '#0f172a',
      intensity: 0.48,
    },
  ],
  amber: [
    { pos: [0, 8, 0], rot: [Math.PI / 2, 0, 0], size: [11, 11], color: '#fef3c7', intensity: 1.95 },
    { pos: [9, 5, 6], rot: [0, -Math.PI / 3, 0], size: [8, 6], color: '#fdba74', intensity: 1.8 },
    { pos: [-9, 4, -5], rot: [0, Math.PI / 3, 0], size: [9, 5], color: '#fde68a', intensity: 1.1 },
    { pos: [0, 3, -10], rot: [0, 0, 0], size: [10, 4], color: '#fbbf24', intensity: 1.3 },
    {
      pos: [0, -6, 0],
      rot: [-Math.PI / 2, 0, 0],
      size: [18, 18],
      color: '#451a03',
      intensity: 0.48,
    },
  ],
};

function buildTabletopEnvironment(
  pmrem: THREE.PMREMGenerator,
  theme: TabletopThemeId,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(TABLETOP_LIGHTING_PALETTES[theme].envBg);

  const disposables: { dispose: () => void }[] = [];
  for (const panel of TABLETOP_STUDIO_PANELS[theme]) {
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

/** Shared studio lighting rig with theme-tuned PMREM IBL, fog, directional key/rim lights, and optional pool spotlight. */
export function TabletopLightingRig({
  shadows,
  shadowMapSize,
  theme,
  enableIbl,
  enableAtmosphere,
  shadowExtent = 8.5,
}: {
  shadows: boolean;
  shadowMapSize: number;
  theme: TabletopThemeId;
  enableIbl: boolean;
  enableAtmosphere: boolean;
  shadowExtent?: number;
}) {
  const { gl, scene, invalidate } = useThree();
  const pmremRef = useRef<THREE.PMREMGenerator | null>(null);
  const envCacheRef = useRef<Map<TabletopThemeId, THREE.WebGLRenderTarget>>(new Map());
  const palette = TABLETOP_LIGHTING_PALETTES[theme];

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

    let envRT = envCacheRef.current.get(theme);
    if (!envRT) {
      envRT = buildTabletopEnvironment(pmremRef.current, theme);
      envCacheRef.current.set(theme, envRT);
    }
    scene.environment = envRT.texture;
    scene.environmentIntensity = palette.envIntensity;
    invalidate();
  }, [scene, theme, enableIbl, palette.envIntensity, invalidate]);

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
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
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
