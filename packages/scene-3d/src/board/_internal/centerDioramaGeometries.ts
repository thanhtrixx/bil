import type { MapId } from '@bil/engine';
import * as THREE from 'three';
import { TILE_SURFACE_Y } from '../boardLayout';
import { type ColoredPart, mergeColoredParts } from '../geometryUtils';

const WATER_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float w1 = sin(r * 18.0 - uTime * 2.1);
    float w2 = cos(p.x * 14.0 + uTime * 1.4) * sin(p.y * 14.0 - uTime * 1.1);
    float ripple = (w1 * 0.5 + w2 * 0.5) * 0.5 + 0.5;

    vec3 baseCol = mix(uDeepColor, uShallowColor, smoothstep(0.18, 0.95, r));
    baseCol += vec3(0.06, 0.1, 0.11) * ripple;

    // Gentle shoreline foam & island ripple ring
    float shore = smoothstep(0.86, 0.98, r);
    float islandRing = exp(-pow((r - 0.46) * 14.0, 2.0)) * (0.45 + 0.35 * sin(uTime * 2.2));
    baseCol = mix(baseCol, uFoamColor, clamp(shore * 0.42 + islandRing * 0.32, 0.0, 0.65));

    // Sun specular glint
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 nrm = normalize(vec3(w2 * 0.09, 1.0, w1 * 0.09));
    vec3 sunDir = normalize(vec3(0.55, 0.85, 0.6));
    float spec = pow(max(dot(reflect(-sunDir, nrm), viewDir), 0.0), 36.0);
    baseCol += vec3(1.0, 0.97, 0.88) * spec * 0.65;

    gl_FragColor = vec4(baseCol, 1.0);
  }
`;

const WATER_PALETTES: Record<MapId, { deep: string; shallow: string }> = {
  vietnam: { deep: '#0c6b78', shallow: '#22a6b3' },
  international: { deep: '#0369a1', shallow: '#38bdf8' },
};

/** Creates the animated GLSL water ShaderMaterial themed for the given map. */
export function createWaterShaderMaterial(mapId: MapId): THREE.ShaderMaterial {
  const palette = WATER_PALETTES[mapId];
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(palette.deep) },
      uShallowColor: { value: new THREE.Color(palette.shallow) },
      uFoamColor: { value: new THREE.Color('#e0f7fa') },
    },
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
  });
}

const TREE_CROWN_PARTS: Record<MapId, ColoredPart[]> = {
  vietnam: [
    { kind: 'cone', args: [0.24, 0.28, 8], pos: [0, -0.08, 0], color: '#166534' },
    { kind: 'cone', args: [0.19, 0.25, 8], pos: [0, 0.08, 0], color: '#15803d' },
    { kind: 'cone', args: [0.13, 0.2, 8], pos: [0, 0.22, 0], color: '#22c55e' },
  ],
  international: [
    { kind: 'sphere', args: [0.18, 10, 8], pos: [0, 0.02, 0], color: '#166534' },
    { kind: 'sphere', args: [0.14, 10, 8], pos: [0.1, -0.03, 0.07], color: '#15803d' },
    { kind: 'sphere', args: [0.13, 10, 8], pos: [-0.09, -0.02, -0.06], color: '#22c55e' },
    { kind: 'sphere', args: [0.12, 10, 8], pos: [0.02, 0.14, -0.02], color: '#15803d' },
  ],
};

/** Vertical offset above the trunk base where the merged tree crown sits per map. */
export const TREE_CROWN_Y_OFFSET: Record<MapId, number> = {
  vietnam: 0.42,
  international: 0.39,
};

/** Builds the merged vertex-colored tree crown geometry for the given map. */
export function createTreeCrownGeometry(mapId: MapId): THREE.BufferGeometry {
  return mergeColoredParts(TREE_CROWN_PARTS[mapId]);
}

/** Builds the merged Chance and Community Chest card stack base geometry. */
export function createCardDeckBasesGeometry(): THREE.BufferGeometry {
  const angle = -Math.PI / 4;
  const decks: readonly { pos: [number, number, number]; edgeColor: string }[] = [
    { pos: [2.25, TILE_SURFACE_Y + 0.075, 2.25], edgeColor: '#c2410c' },
    { pos: [-2.25, TILE_SURFACE_Y + 0.075, -2.25], edgeColor: '#0369a1' },
  ];
  const parts: ColoredPart[] = [];
  for (const d of decks) {
    parts.push({
      kind: 'box',
      args: [1.32, 0.14, 0.9],
      pos: d.pos,
      rot: [0, angle, 0],
      color: '#efe7d5',
    });
    parts.push({
      kind: 'box',
      args: [1.34, 0.032, 0.92],
      pos: [d.pos[0], d.pos[1] - 0.055, d.pos[2]],
      rot: [0, angle, 0],
      color: d.edgeColor,
    });
  }
  return mergeColoredParts(parts);
}

/** Builds the merged Thap Rua (Turtle Tower) centerpiece geometry. */
export function createTurtleTowerGeometry(): THREE.BufferGeometry {
  const stone = '#e6dec8';
  const roof = '#b91c1c';
  const trim = '#d4af37';
  const alcove = '#451a03';

  return mergeColoredParts([
    // Grassy stone island & terrace plinth
    { kind: 'cylinder', args: [0.76, 0.92, 0.12, 20], pos: [0, 0.07, 0], color: '#5b8c2a' },
    { kind: 'cylinder', args: [0.56, 0.64, 0.07, 8], pos: [0, 0.155, 0], color: '#cbd5e1' },
    // Lower story + 3 arched alcoves (front/back)
    { kind: 'box', args: [0.64, 0.24, 0.48], pos: [0, 0.3, 0], color: stone },
    { kind: 'box', args: [0.12, 0.15, 0.5], pos: [-0.18, 0.28, 0], color: alcove },
    { kind: 'box', args: [0.12, 0.15, 0.5], pos: [0, 0.28, 0], color: alcove },
    { kind: 'box', args: [0.12, 0.15, 0.5], pos: [0.18, 0.28, 0], color: alcove },
    // 1st-tier curved overhanging tiled roof
    { kind: 'box', args: [0.78, 0.04, 0.62], pos: [0, 0.435, 0], color: roof },
    {
      kind: 'cone',
      args: [0.54, 0.13, 4],
      pos: [0, 0.51, 0],
      rot: [0, Math.PI / 4, 0],
      color: roof,
    },
    // 2nd story + arched openings
    { kind: 'box', args: [0.44, 0.19, 0.34], pos: [0, 0.61, 0], color: stone },
    { kind: 'box', args: [0.1, 0.11, 0.36], pos: [-0.1, 0.6, 0], color: alcove },
    { kind: 'box', args: [0.1, 0.11, 0.36], pos: [0.1, 0.6, 0], color: alcove },
    // Upper pavilion roof & gilded spire
    { kind: 'box', args: [0.56, 0.032, 0.46], pos: [0, 0.72, 0], color: roof },
    {
      kind: 'cone',
      args: [0.39, 0.15, 4],
      pos: [0, 0.805, 0],
      rot: [0, Math.PI / 4, 0],
      color: roof,
    },
    { kind: 'cylinder', args: [0.012, 0.025, 0.12, 8], pos: [0, 0.92, 0], color: trim },
    { kind: 'sphere', args: [0.03, 8, 6], pos: [0, 0.985, 0], color: trim },
  ]);
}

/** Builds the merged arched vermilion Cau The Huc bridge geometry. */
export function createTheHucBridgeGeometry(): THREE.BufferGeometry {
  const red = '#dc2626';
  const darkRed = '#991b1b';
  const gold = '#d4af37';
  const parts: ColoredPart[] = [];
  const segs = 9;
  const startX = 0.68;
  const endX = 2.02;

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const tm = (t0 + t1) / 2;
    const x = startX + tm * (endX - startX);
    const archY = 0.09 + Math.sin(tm * Math.PI) * 0.22;
    const slope = Math.cos(tm * Math.PI) * 0.28;
    const segLen = (endX - startX) / segs + 0.02;

    parts.push({
      kind: 'box',
      args: [segLen, 0.045, 0.32],
      pos: [x, archY, 0],
      rot: [0, 0, slope],
      color: red,
    });
    parts.push({
      kind: 'box',
      args: [segLen, 0.025, 0.025],
      pos: [x, archY + 0.095, 0.145],
      rot: [0, 0, slope],
      color: red,
    });
    parts.push({
      kind: 'box',
      args: [segLen, 0.025, 0.025],
      pos: [x, archY + 0.095, -0.145],
      rot: [0, 0, slope],
      color: red,
    });
    if (i % 2 === 0) {
      parts.push({
        kind: 'cylinder',
        args: [0.014, 0.014, 0.11, 6],
        pos: [x, archY + 0.05, 0.145],
        color: darkRed,
      });
      parts.push({
        kind: 'cylinder',
        args: [0.014, 0.014, 0.11, 6],
        pos: [x, archY + 0.05, -0.145],
        color: darkRed,
      });
    }
  }

  // Twin entrance pillars at lake bank
  parts.push({
    kind: 'cylinder',
    args: [0.026, 0.03, 0.24, 8],
    pos: [endX, 0.18, 0.16],
    color: red,
  });
  parts.push({
    kind: 'cylinder',
    args: [0.026, 0.03, 0.24, 8],
    pos: [endX, 0.18, -0.16],
    color: red,
  });
  parts.push({ kind: 'sphere', args: [0.032, 8, 6], pos: [endX, 0.31, 0.16], color: gold });
  parts.push({ kind: 'sphere', args: [0.032, 8, 6], pos: [endX, 0.31, -0.16], color: gold });

  return mergeColoredParts(parts);
}

/** Builds the merged glowing hanging lanterns geometry around Turtle Tower. */
export function createLanternsGeometry(): THREE.BufferGeometry {
  const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  return mergeColoredParts(
    angles.map((ang) => ({
      kind: 'sphere',
      args: [0.044, 8, 6],
      pos: [Math.cos(ang) * 0.44, 0.39, Math.sin(ang) * 0.44],
      color: '#fde047',
    })),
  );
}

/** Builds the merged lotus pad and blossom geometry for instanced lake placement. */
export function createLotusGeometry(): THREE.BufferGeometry {
  return mergeColoredParts([
    { kind: 'cylinder', args: [0.14, 0.14, 0.015, 10], pos: [0, 0, 0], color: '#16a34a' },
    { kind: 'cone', args: [0.058, 0.065, 6], pos: [0, 0.028, 0], color: '#f472b6' },
  ]);
}

/** Builds the merged gilded armillary globe geometry for the international fountain. */
export function createArmillaryGlobeGeometry(): THREE.BufferGeometry {
  return mergeColoredParts([
    { kind: 'sphere', args: [0.3, 18, 14], pos: [0, 0, 0], color: '#eab308' },
    {
      kind: 'torus',
      args: [0.4, 0.022, 8, 28],
      pos: [0, 0, 0],
      rot: [Math.PI / 3, 0, 0],
      color: '#d4af37',
    },
    {
      kind: 'torus',
      args: [0.4, 0.022, 8, 28],
      pos: [0, 0, 0],
      rot: [0, Math.PI / 4, Math.PI / 2.2],
      color: '#facc15',
    },
  ]);
}
