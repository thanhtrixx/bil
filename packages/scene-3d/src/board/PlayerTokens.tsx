import type { GameState, PlayerState, TokenKind } from '@bil/engine';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import {
  getEdgeForwardYaw,
  type TokenMotionState,
  updateTokenFrame,
} from './_internal/tokenMotion';

function TokenGeometry({ kind, color }: { kind: TokenKind; color: string }) {
  switch (kind) {
    case 'tophat':
      return (
        <group>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.22, 0.04, 18]} />
            <meshStandardMaterial color={color} roughness={0.18} metalness={0.55} />
          </mesh>
          <mesh position={[0, 0.26, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.15, 0.26, 18]} />
            <meshStandardMaterial color={color} roughness={0.18} metalness={0.55} />
          </mesh>
        </group>
      );
    case 'car':
      return (
        <group>
          <mesh position={[0, 0.16, 0]} castShadow>
            <boxGeometry args={[0.24, 0.1, 0.38]} />
            <meshStandardMaterial color={color} roughness={0.16} metalness={0.62} />
          </mesh>
          <mesh position={[0, 0.25, -0.02]} castShadow>
            <boxGeometry args={[0.2, 0.1, 0.2]} />
            <meshStandardMaterial color={color} roughness={0.16} metalness={0.62} />
          </mesh>
        </group>
      );
    case 'ship':
      return (
        <group>
          <mesh position={[0, 0.15, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.1, 0.12, 6]} />
            <meshStandardMaterial color={color} roughness={0.2} metalness={0.52} />
          </mesh>
          <mesh position={[0, 0.3, 0]} castShadow>
            <coneGeometry args={[0.12, 0.22, 4]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.2} />
          </mesh>
        </group>
      );
    case 'crown':
      return (
        <group>
          <mesh position={[0, 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.14, 0.16, 8]} />
            <meshStandardMaterial color={color} roughness={0.16} metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.3, 0]} castShadow>
            <octahedronGeometry args={[0.1, 0]} />
            <meshStandardMaterial color="#facc15" roughness={0.15} metalness={0.85} />
          </mesh>
        </group>
      );
    case 'rocket':
      return (
        <group>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 0.24, 14]} />
            <meshStandardMaterial color={color} roughness={0.2} metalness={0.58} />
          </mesh>
          <mesh position={[0, 0.4, 0]} castShadow>
            <coneGeometry args={[0.09, 0.14, 14]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.24} metalness={0.25} />
          </mesh>
        </group>
      );
    case 'gem':
      return (
        <mesh position={[0, 0.24, 0]} castShadow>
          <octahedronGeometry args={[0.18, 0]} />
          <meshStandardMaterial color={color} roughness={0.12} metalness={0.68} />
        </mesh>
      );
  }
}

function SingleToken({
  player,
  isActive,
  gameState,
}: {
  player: PlayerState;
  isActive: boolean;
  gameState: GameState;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const motionRef = useRef<TokenMotionState>({
    posVec: new THREE.Vector3(),
    curYaw: getEdgeForwardYaw(player.position),
    wasHopping: false,
    squashTime: 0,
  });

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
      {/* Ceramic Pedestal */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.19, 0.22, 0.1, 20]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.22} metalness={0.2} />
      </mesh>
      {isActive && (
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.31, 24]} />
          <meshBasicMaterial color={player.color} transparent opacity={0.85} />
        </mesh>
      )}
      <TokenGeometry kind={player.token} color={player.color} />
    </group>
  );
}

export function PlayerTokens({ gameState }: { gameState: GameState }) {
  const activeId = gameState.players[gameState.activePlayerIndex]?.id;
  return (
    <group>
      {gameState.players.map((p) => (
        <SingleToken
          key={p.id}
          player={p}
          isActive={p.id === activeId && gameState.phase !== 'GAME_OVER'}
          gameState={gameState}
        />
      ))}
    </group>
  );
}
