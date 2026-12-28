import type { MapId } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { type ComponentType, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TILE_SURFACE_Y } from './boardLayout';
import { type ColoredPart, mergeColoredParts } from './geometryUtils';
import { getCardDeckTextures, getCourtyardStoneTextures } from './proceduralTextureFactory';

interface CenterDioramaProps {
  mapId: MapId;
  enableDecorProps: boolean;
}

const TREE_POSITIONS: [number, number, number][] = [
  [-3.2, TILE_SURFACE_Y, -3.1],
  [-3.5, TILE_SURFACE_Y, 2.8],
  [3.3, TILE_SURFACE_Y, -3.2],
  [3.4, TILE_SURFACE_Y, 3.1],
  [-2.1, TILE_SURFACE_Y, 3.3],
  [2.2, TILE_SURFACE_Y, -3.4],
];

const LAMP_POSITIONS: readonly [number, number][] = [
  [-2.45, -0.35],
  [0.0, -2.45],
  [2.45, -1.95],
  [-2.35, 1.95],
];

const LOTUS_OFFSETS: [number, number, number][] = [
  [-1.08, 0.045, 0.88],
  [-1.35, 0.045, -0.58],
  [0.62, 0.045, -1.28],
  [1.12, 0.045, 1.05],
];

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

function createWaterShaderMaterial(mapId: MapId): THREE.ShaderMaterial {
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

const TREE_CROWN_Y_OFFSET: Record<MapId, number> = {
  vietnam: 0.42,
  international: 0.39,
};

function createTreeCrownGeometry(mapId: MapId): THREE.BufferGeometry {
  return mergeColoredParts(TREE_CROWN_PARTS[mapId]);
}

function InstancedTrees({ mapId }: { mapId: MapId }) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);

  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.045, 0.07, 0.3, 8), []);
  const crownGeo = useMemo(() => createTreeCrownGeometry(mapId), [mapId]);

  useEffect(() => {
    return () => {
      trunkGeo.dispose();
      crownGeo.dispose();
    };
  }, [trunkGeo, crownGeo]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    TREE_POSITIONS.forEach((pos, idx) => {
      dummy.position.set(pos[0], pos[1] + 0.15, pos[2]);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pos[0], pos[1] + TREE_CROWN_Y_OFFSET[mapId], pos[2]);
      dummy.updateMatrix();
      crownRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current) crownRef.current.instanceMatrix.needsUpdate = true;
  }, [mapId]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeo, undefined, TREE_POSITIONS.length]}>
        <meshStandardMaterial color="#5c3a21" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[crownGeo, undefined, TREE_POSITIONS.length]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.72} />
      </instancedMesh>
    </group>
  );
}

function CourtyardLamps() {
  const { postGeo, globeGeo } = useMemo(() => {
    const posts: ColoredPart[] = [];
    const globes: ColoredPart[] = [];
    for (const [x, z] of LAMP_POSITIONS) {
      posts.push(
        { kind: 'cylinder', args: [0.055, 0.072, 0.04, 10], pos: [x, 0.02, z], color: '#3b332b' },
        { kind: 'cylinder', args: [0.016, 0.024, 0.44, 8], pos: [x, 0.24, z], color: '#292524' },
        { kind: 'cone', args: [0.07, 0.05, 8], pos: [x, 0.54, z], color: '#d4af37' },
      );
      globes.push({ kind: 'sphere', args: [0.048, 10, 8], pos: [x, 0.48, z], color: '#fef08a' });
    }
    return { postGeo: mergeColoredParts(posts), globeGeo: mergeColoredParts(globes) };
  }, []);

  useEffect(() => {
    return () => {
      postGeo.dispose();
      globeGeo.dispose();
    };
  }, [postGeo, globeGeo]);

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      <mesh geometry={postGeo} castShadow>
        <meshStandardMaterial vertexColors roughness={0.32} metalness={0.65} />
      </mesh>
      <mesh geometry={globeGeo}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
    </group>
  );
}

function ParlorBankerTray() {
  const { brassGeo, billsGeo } = useMemo(() => {
    const brass: ColoredPart[] = [
      { kind: 'box', args: [1.35, 0.04, 2.75], pos: [0, 0.02, 0], color: '#9c7c38' },
      { kind: 'box', args: [1.38, 0.14, 0.07], pos: [0, 0.08, -1.36], color: '#c9a653' },
      { kind: 'box', args: [1.38, 0.14, 0.07], pos: [0, 0.08, 1.36], color: '#c9a653' },
      { kind: 'box', args: [0.07, 0.14, 2.78], pos: [-0.66, 0.08, 0], color: '#c9a653' },
      { kind: 'box', args: [0.07, 0.14, 2.78], pos: [0.66, 0.08, 0], color: '#c9a653' },
      { kind: 'box', args: [1.26, 0.1, 0.04], pos: [0, 0.06, -0.42], color: '#b59242' },
      { kind: 'box', args: [1.26, 0.1, 0.04], pos: [0, 0.06, 0.45], color: '#b59242' },
      { kind: 'box', args: [0.44, 0.03, 0.04], pos: [0, 0.16, -1.42], color: '#d4af37' },
      { kind: 'box', args: [0.44, 0.03, 0.04], pos: [0, 0.16, 1.42], color: '#d4af37' },
      {
        kind: 'cylinder',
        args: [0.16, 0.16, 0.12, 16],
        pos: [-0.32, 0.1, -0.05],
        color: '#eab308',
      },
      {
        kind: 'cylinder',
        args: [0.16, 0.16, 0.09, 16],
        pos: [0.04, 0.085, 0.08],
        color: '#d4af37',
      },
      {
        kind: 'cylinder',
        args: [0.15, 0.15, 0.14, 16],
        pos: [0.36, 0.11, -0.08],
        color: '#cbd5e1',
      },
      {
        kind: 'cylinder',
        args: [0.14, 0.14, 0.06, 16],
        pos: [-0.24, 0.07, 0.24],
        color: '#ca8a04',
      },
    ];
    const bills: ColoredPart[] = [
      { kind: 'box', args: [1.22, 0.015, 2.6], pos: [0, 0.042, 0], color: '#1b382a' },
      { kind: 'box', args: [0.98, 0.09, 0.64], pos: [0, 0.095, -0.88], color: '#f3d5d8' },
      { kind: 'box', args: [0.22, 0.095, 0.66], pos: [0, 0.095, -0.88], color: '#b91c1c' },
      { kind: 'box', args: [0.98, 0.1, 0.64], pos: [0, 0.1, 0.9], color: '#d1fae5' },
      { kind: 'box', args: [0.22, 0.105, 0.66], pos: [0, 0.1, 0.9], color: '#047857' },
    ];
    return { brassGeo: mergeColoredParts(brass), billsGeo: mergeColoredParts(bills) };
  }, []);

  useEffect(() => {
    return () => {
      brassGeo.dispose();
      billsGeo.dispose();
    };
  }, [brassGeo, billsGeo]);

  return (
    <group position={[-8.35, -0.1, 2.4]} rotation={[0, 0.18, 0]}>
      <mesh geometry={brassGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh geometry={billsGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.68} metalness={0.04} />
      </mesh>
    </group>
  );
}

function createCardDeckBasesGeometry(): THREE.BufferGeometry {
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

function CardStacks() {
  const deckTextures = useMemo(() => getCardDeckTextures(), []);
  const basesGeo = useMemo(() => createCardDeckBasesGeometry(), []);

  useEffect(() => {
    return () => {
      basesGeo.dispose();
    };
  }, [basesGeo]);

  return (
    <group>
      <mesh geometry={basesGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.58} />
      </mesh>
      <group position={[2.25, TILE_SURFACE_Y + 0.075, 2.25]} rotation={[0, -Math.PI / 4, 0]}>
        <mesh position={[0.015, 0.079, -0.01]} rotation={[-Math.PI / 2, 0, 0.04]}>
          <planeGeometry args={[1.28, 0.86]} />
          <meshStandardMaterial
            map={deckTextures.chance}
            roughness={0.38}
            metalness={0.08}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      </group>
      <group position={[-2.25, TILE_SURFACE_Y + 0.075, -2.25]} rotation={[0, -Math.PI / 4, 0]}>
        <mesh position={[0.015, 0.079, -0.01]} rotation={[-Math.PI / 2, 0, 0.04]}>
          <planeGeometry args={[1.28, 0.86]} />
          <meshStandardMaterial
            map={deckTextures.chest}
            roughness={0.38}
            metalness={0.08}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      </group>
    </group>
  );
}

function createTurtleTowerGeometry(): THREE.BufferGeometry {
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

function createTheHucBridgeGeometry(): THREE.BufferGeometry {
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

function createLanternsGeometry(): THREE.BufferGeometry {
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

function createLotusGeometry(): THREE.BufferGeometry {
  return mergeColoredParts([
    { kind: 'cylinder', args: [0.14, 0.14, 0.015, 10], pos: [0, 0, 0], color: '#16a34a' },
    { kind: 'cone', args: [0.058, 0.065, 6], pos: [0, 0.028, 0], color: '#f472b6' },
  ]);
}

function VietnamLakeDiorama() {
  const lotusMeshRef = useRef<THREE.InstancedMesh>(null);
  const lanternMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const waterMat = useMemo(() => createWaterShaderMaterial('vietnam'), []);
  const towerGeo = useMemo(() => createTurtleTowerGeometry(), []);
  const bridgeGeo = useMemo(() => createTheHucBridgeGeometry(), []);
  const lanternsGeo = useMemo(() => createLanternsGeometry(), []);
  const lotusGeo = useMemo(() => createLotusGeometry(), []);

  useEffect(() => {
    return () => {
      waterMat.dispose();
      towerGeo.dispose();
      bridgeGeo.dispose();
      lanternsGeo.dispose();
      lotusGeo.dispose();
    };
  }, [waterMat, towerGeo, bridgeGeo, lanternsGeo, lotusGeo]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    waterMat.uniforms.uTime!.value = t;

    const lotusMesh = lotusMeshRef.current;
    if (lotusMesh) {
      LOTUS_OFFSETS.forEach((pos, idx) => {
        dummy.position.set(pos[0], 0.046 + Math.sin(t * 1.6 + idx * 1.4) * 0.012, pos[2]);
        dummy.rotation.set(0, idx * 0.8 + Math.sin(t * 0.7 + idx) * 0.08, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lotusMesh.setMatrixAt(idx, dummy.matrix);
      });
      lotusMesh.instanceMatrix.needsUpdate = true;
    }

    if (lanternMatRef.current) {
      lanternMatRef.current.emissiveIntensity = 1.15 + Math.sin(t * 2.8) * 0.25;
    }
  });

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      {/* Animated GLSL Turquoise Hoan Kiem Lake */}
      <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
        <circleGeometry args={[1.98, 40]} />
      </mesh>
      {/* Carved Stone Embankment Rim */}
      <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <torusGeometry args={[2.0, 0.075, 8, 40]} />
        <meshStandardMaterial color="#d6cfc0" roughness={0.68} />
      </mesh>
      {/* 2-Tier Thap Rua (Turtle Tower) */}
      <mesh geometry={towerGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.5} metalness={0.14} />
      </mesh>
      {/* Glowing Hanging Lanterns (merged into 1 draw call) */}
      <mesh geometry={lanternsGeo}>
        <meshStandardMaterial
          ref={lanternMatRef}
          color="#fde047"
          emissive="#fb923c"
          emissiveIntensity={1.35}
          toneMapped={false}
        />
      </mesh>
      {/* Bobbing Lotus Pads (instanced in 1 draw call) */}
      <instancedMesh
        ref={lotusMeshRef}
        args={[lotusGeo, undefined, LOTUS_OFFSETS.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.48} />
      </instancedMesh>
      {/* Arched Vermilion Cau The Huc Bridge */}
      <mesh geometry={bridgeGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.42} metalness={0.08} />
      </mesh>
    </group>
  );
}

function createArmillaryGlobeGeometry(): THREE.BufferGeometry {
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

function InternationalFountainDiorama() {
  const globeRef = useRef<THREE.Mesh>(null);
  const waterMat = useMemo(() => createWaterShaderMaterial('international'), []);
  const globeGeo = useMemo(() => createArmillaryGlobeGeometry(), []);

  useEffect(() => {
    return () => {
      waterMat.dispose();
      globeGeo.dispose();
    };
  }, [waterMat, globeGeo]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    waterMat.uniforms.uTime!.value = t;
    if (globeRef.current) {
      globeRef.current.rotation.y = 0.4 + t * 0.25;
    }
  });

  return (
    <group position={[0, TILE_SURFACE_Y, 0]}>
      {/* Tiered Marble Plaza Fountain Basin */}
      <mesh position={[0, 0.035, 0]} receiveShadow>
        <cylinderGeometry args={[1.88, 2.02, 0.07, 36]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.64, 0.065, 8, 36]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.36} />
      </mesh>
      {/* Animated GLSL Fountain Water */}
      <mesh position={[0, 0.082, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
        <circleGeometry args={[1.6, 36]} />
      </mesh>
      {/* Fluted Pedestal + Spinning Gilded Armillary Globe */}
      <mesh position={[0, 0.27, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.46, 0.4, 16]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.35} />
      </mesh>
      <mesh ref={globeRef} geometry={globeGeo} position={[0, 0.78, 0]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.2} metalness={0.86} />
      </mesh>
    </group>
  );
}

const CENTERPIECE_COMPONENTS: Record<MapId, ComponentType> = {
  vietnam: VietnamLakeDiorama,
  international: InternationalFountainDiorama,
};

/** Central board courtyard diorama with procedural stone/marble base, GLSL water, parlor lamps, and brass banker tray. */
export function CenterDiorama({ mapId, enableDecorProps }: CenterDioramaProps) {
  const courtyardTex = useMemo(() => getCourtyardStoneTextures(mapId), [mapId]);
  const Centerpiece = CENTERPIECE_COMPONENTS[mapId];

  return (
    <group>
      {/* Inner courtyard base with procedural travertine/marble stone */}
      <mesh position={[0, TILE_SURFACE_Y - 0.02, 0]} receiveShadow>
        <boxGeometry args={[8.9, 0.04, 8.9]} />
        <meshStandardMaterial
          map={courtyardTex.map}
          bumpMap={courtyardTex.bumpMap}
          bumpScale={0.008}
          roughness={0.72}
          metalness={0.04}
        />
      </mesh>

      <CardStacks />

      <Centerpiece />

      {enableDecorProps && (
        <>
          <InstancedTrees mapId={mapId} />
          <CourtyardLamps />
          <ParlorBankerTray />
        </>
      )}
    </group>
  );
}
