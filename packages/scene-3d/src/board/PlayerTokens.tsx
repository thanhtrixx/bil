import type { GameState, PlayerState, TokenKind } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import {
  getEdgeForwardYaw,
  type TokenMotionState,
  updateTokenFrame,
} from './_internal/tokenMotion';
import { type ColoredPart, mergeColoredParts } from './geometryUtils';
import { getContactShadowTexture } from './proceduralTextureFactory';

const BRASS = '#d4af37';
const IVORY = '#f8fafc';
const OBSIDIAN = '#1e293b';

function buildTopHatParts(color: string): ColoredPart[] {
  return [
    { kind: 'cylinder', args: [0.22, 0.24, 0.035, 20], pos: [0, 0.115, 0], color },
    {
      kind: 'torus',
      args: [0.225, 0.014, 8, 20],
      pos: [0, 0.125, 0],
      rot: [Math.PI / 2, 0, 0],
      color,
    },
    { kind: 'cylinder', args: [0.155, 0.135, 0.25, 20], pos: [0, 0.255, 0], color },
    { kind: 'cylinder', args: [0.144, 0.142, 0.045, 20], pos: [0, 0.16, 0], color: BRASS },
    { kind: 'box', args: [0.055, 0.055, 0.02], pos: [0, 0.16, 0.142], color: IVORY },
    { kind: 'cylinder', args: [0.156, 0.156, 0.015, 20], pos: [0, 0.382, 0], color },
  ];
}

function buildCarParts(color: string): ColoredPart[] {
  const wheelY = 0.135;
  return [
    { kind: 'box', args: [0.22, 0.08, 0.38], pos: [0, 0.165, 0], color },
    { kind: 'box', args: [0.18, 0.05, 0.14], pos: [0, 0.21, 0.1], color },
    { kind: 'box', args: [0.19, 0.095, 0.18], pos: [0, 0.25, -0.04], color },
    { kind: 'box', args: [0.17, 0.055, 0.02], pos: [0, 0.25, 0.055], color: '#bae6fd' },
    { kind: 'box', args: [0.14, 0.045, 0.02], pos: [0, 0.165, 0.195], color: BRASS },
    {
      kind: 'cylinder',
      args: [0.048, 0.048, 0.04, 12],
      pos: [-0.115, wheelY, 0.11],
      rot: [0, 0, Math.PI / 2],
      color: OBSIDIAN,
    },
    {
      kind: 'cylinder',
      args: [0.048, 0.048, 0.04, 12],
      pos: [0.115, wheelY, 0.11],
      rot: [0, 0, Math.PI / 2],
      color: OBSIDIAN,
    },
    {
      kind: 'cylinder',
      args: [0.048, 0.048, 0.04, 12],
      pos: [-0.115, wheelY, -0.11],
      rot: [0, 0, Math.PI / 2],
      color: OBSIDIAN,
    },
    {
      kind: 'cylinder',
      args: [0.048, 0.048, 0.04, 12],
      pos: [0.115, wheelY, -0.11],
      rot: [0, 0, Math.PI / 2],
      color: OBSIDIAN,
    },
    {
      kind: 'cylinder',
      args: [0.022, 0.022, 0.046, 10],
      pos: [-0.115, wheelY, 0.11],
      rot: [0, 0, Math.PI / 2],
      color: BRASS,
    },
    {
      kind: 'cylinder',
      args: [0.022, 0.022, 0.046, 10],
      pos: [0.115, wheelY, 0.11],
      rot: [0, 0, Math.PI / 2],
      color: BRASS,
    },
    {
      kind: 'cylinder',
      args: [0.022, 0.022, 0.046, 10],
      pos: [-0.115, wheelY, -0.11],
      rot: [0, 0, Math.PI / 2],
      color: BRASS,
    },
    {
      kind: 'cylinder',
      args: [0.022, 0.022, 0.046, 10],
      pos: [0.115, wheelY, -0.11],
      rot: [0, 0, Math.PI / 2],
      color: BRASS,
    },
  ];
}

function buildShipParts(color: string): ColoredPart[] {
  return [
    {
      kind: 'cylinder',
      args: [0.15, 0.09, 0.1, 8],
      pos: [0, 0.15, 0],
      scale: [0.95, 1, 1.55],
      color,
    },
    { kind: 'box', args: [0.18, 0.022, 0.34], pos: [0, 0.205, 0], color: BRASS },
    { kind: 'cylinder', args: [0.014, 0.018, 0.28, 8], pos: [0, 0.34, -0.02], color: '#78350f' },
    {
      kind: 'box',
      args: [0.22, 0.15, 0.018],
      pos: [0, 0.33, 0.02],
      rot: [0.12, 0, 0],
      color: IVORY,
    },
    {
      kind: 'box',
      args: [0.15, 0.09, 0.016],
      pos: [0, 0.43, -0.01],
      rot: [0.08, 0, 0],
      color: IVORY,
    },
    {
      kind: 'cone',
      args: [0.032, 0.09, 6],
      pos: [0, 0.25, 0.19],
      rot: [Math.PI / 2.6, 0, 0],
      color: BRASS,
    },
    { kind: 'box', args: [0.06, 0.03, 0.012], pos: [0.03, 0.48, -0.02], color: '#ef4444' },
  ];
}

function buildCrownParts(color: string): ColoredPart[] {
  const parts: ColoredPart[] = [
    { kind: 'cylinder', args: [0.175, 0.145, 0.11, 16], pos: [0, 0.16, 0], color },
    {
      kind: 'torus',
      args: [0.16, 0.022, 8, 18],
      pos: [0, 0.12, 0],
      rot: [Math.PI / 2, 0, 0],
      color: BRASS,
    },
    {
      kind: 'sphere',
      args: [0.135, 12, 8],
      pos: [0, 0.22, 0],
      scale: [1, 0.65, 1],
      color: '#991b1b',
    },
    { kind: 'octahedron', args: [0.055, 0], pos: [0, 0.35, 0], color: BRASS },
  ];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const x = Math.cos(ang) * 0.162;
    const z = Math.sin(ang) * 0.162;
    parts.push({ kind: 'cone', args: [0.042, 0.11, 6], pos: [x, 0.255, z], color: BRASS });
    parts.push({ kind: 'sphere', args: [0.022, 8, 6], pos: [x, 0.31, z], color: IVORY });
  }
  return parts;
}

function buildRocketParts(color: string): ColoredPart[] {
  const parts: ColoredPart[] = [
    { kind: 'cylinder', args: [0.075, 0.105, 0.24, 16], pos: [0, 0.25, 0], color },
    { kind: 'cone', args: [0.076, 0.13, 16], pos: [0, 0.435, 0], color: IVORY },
    { kind: 'cylinder', args: [0.068, 0.052, 0.055, 14], pos: [0, 0.12, 0], color: OBSIDIAN },
    { kind: 'torus', args: [0.036, 0.01, 8, 14], pos: [0, 0.28, 0.088], color: BRASS },
    { kind: 'sphere', args: [0.028, 10, 8], pos: [0, 0.28, 0.084], color: '#38bdf8' },
  ];
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    parts.push({
      kind: 'box',
      args: [0.02, 0.12, 0.11],
      pos: [Math.sin(ang) * 0.11, 0.17, Math.cos(ang) * 0.11],
      rot: [0, ang, 0],
      color: '#ef4444',
    });
  }
  return parts;
}

function buildGemParts(color: string): ColoredPart[] {
  const parts: ColoredPart[] = [
    { kind: 'cylinder', args: [0.13, 0.09, 0.045, 8], pos: [0, 0.125, 0], color: BRASS },
    { kind: 'cone', args: [0.155, 0.16, 8], pos: [0, 0.205, 0], rot: [Math.PI, 0, 0], color },
    { kind: 'cylinder', args: [0.095, 0.155, 0.08, 8], pos: [0, 0.325, 0], color },
  ];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    parts.push({
      kind: 'cylinder',
      args: [0.012, 0.015, 0.16, 6],
      pos: [Math.cos(ang) * 0.13, 0.21, Math.sin(ang) * 0.13],
      color: BRASS,
    });
  }
  return parts;
}

const PEDESTAL_PARTS: readonly ColoredPart[] = [
  { kind: 'cylinder', args: [0.185, 0.215, 0.085, 20], pos: [0, 0.048, 0], color: '#f4efe2' },
  {
    kind: 'torus',
    args: [0.212, 0.016, 8, 24],
    pos: [0, 0.018, 0],
    rot: [Math.PI / 2, 0, 0],
    color: BRASS,
  },
  {
    kind: 'torus',
    args: [0.184, 0.012, 8, 24],
    pos: [0, 0.09, 0],
    rot: [Math.PI / 2, 0, 0],
    color: BRASS,
  },
];

function getTokenFigurineParts(kind: TokenKind, color: string): ColoredPart[] {
  switch (kind) {
    case 'tophat':
      return buildTopHatParts(color);
    case 'car':
      return buildCarParts(color);
    case 'ship':
      return buildShipParts(color);
    case 'crown':
      return buildCrownParts(color);
    case 'rocket':
      return buildRocketParts(color);
    case 'gem':
      return buildGemParts(color);
  }
}

function buildTokenGeometry(kind: TokenKind, color: string): THREE.BufferGeometry {
  return mergeColoredParts([...PEDESTAL_PARTS, ...getTokenFigurineParts(kind, color)]);
}

function SingleToken({
  player,
  isActive,
  gameState,
  shadowGeo,
  shadowTex,
}: {
  player: PlayerState;
  isActive: boolean;
  gameState: GameState;
  shadowGeo: THREE.BufferGeometry;
  shadowTex: THREE.CanvasTexture;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const motionRef = useRef<TokenMotionState>({
    posVec: new THREE.Vector3(),
    curYaw: getEdgeForwardYaw(player.position),
    wasHopping: false,
    squashTime: 0,
  });

  const tokenGeo = useMemo(
    () => buildTokenGeometry(player.token, player.color),
    [player.token, player.color],
  );

  useEffect(() => {
    return () => {
      tokenGeo.dispose();
    };
  }, [tokenGeo]);

  useFrame(({ clock }, delta) => {
    const g = groupRef.current;
    if (!g) return;
    updateTokenFrame(
      g,
      player,
      isActive,
      gameState,
      useAnimationDirector.getState(),
      clock.elapsedTime,
      delta,
      motionRef.current,
    );
  });

  if (player.bankrupt) return null;

  return (
    <group ref={groupRef}>
      <mesh geometry={shadowGeo} position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial
          map={shadowTex}
          transparent
          opacity={0.48}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
      {isActive && (
        <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.32, 28]} />
          <meshBasicMaterial color={player.color} transparent opacity={0.85} />
        </mesh>
      )}
      <mesh geometry={tokenGeo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.24} metalness={0.52} />
      </mesh>
    </group>
  );
}

/** Renders all active sculpted 3D player tokens on brass-trimmed ceramic pedestals. */
export function PlayerTokens({ gameState }: { gameState: GameState }) {
  const activeId = gameState.players[gameState.activePlayerIndex]?.id;
  const shadowGeo = useMemo(() => new THREE.PlaneGeometry(0.56, 0.56), []);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  useEffect(() => {
    return () => {
      shadowGeo.dispose();
    };
  }, [shadowGeo]);

  return (
    <group>
      {gameState.players.map((p) => (
        <SingleToken
          key={p.id}
          player={p}
          isActive={p.id === activeId && gameState.phase !== 'GAME_OVER'}
          gameState={gameState}
          shadowGeo={shadowGeo}
          shadowTex={shadowTex}
        />
      ))}
    </group>
  );
}
