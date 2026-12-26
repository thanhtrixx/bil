import type { GameState } from '@bil/engine';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useAnimationDirector } from '../director/animationDirector';
import {
  MAX_COINS,
  MAX_CONFETTI,
  MAX_MONOPOLY_RINGS,
  updateEffectsFrame,
} from './_internal/effectsFrame';
import { getTileTransform, TILE_SURFACE_Y } from './boardLayout';
import { createMonopolyGlowMaterial } from './glowShaders';

interface AnimatedEffectsProps {
  enabled: boolean;
  gameState: GameState;
}

function FloatingBadgesLayer() {
  const badges = useAnimationDirector((s) => s.floatingBadges);
  if (badges.length === 0) return null;

  return (
    <group>
      {badges.map((b) => {
        const t = getTileTransform(b.tileIndex);
        return (
          <Html
            key={b.id}
            position={[t.position[0], TILE_SURFACE_Y + 0.95, t.position[2]]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.88)',
                color: b.color,
                border: `1.5px solid ${b.color}`,
                borderRadius: '999px',
                padding: '2px 10px',
                fontWeight: 800,
                fontSize: '13px',
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
              }}
            >
              {b.text}
            </div>
          </Html>
        );
      })}
    </group>
  );
}

/** Renders 3D animated VFX including jail bars, burst rings, gold coin arcs, Monopoly glow flashes, and confetti. */
export function AnimatedEffects({ enabled, gameState }: AnimatedEffectsProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const coinsRef = useRef<THREE.InstancedMesh>(null);
  const confettiRef = useRef<THREE.InstancedMesh>(null);
  const monopolyRef = useRef<THREE.InstancedMesh>(null);
  const cardRef = useRef<THREE.Group>(null);
  const cardFrontMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const jailBarsRef = useRef<THREE.Group>(null);

  const { camera } = useThree();

  const geos = useMemo(
    () => ({
      coin: new THREE.CylinderGeometry(0.11, 0.11, 0.032, 12),
      confetti: new THREE.BoxGeometry(0.08, 0.015, 0.05),
      monopolyRing: new THREE.PlaneGeometry(1.05, 1.05),
    }),
    [],
  );
  const monopolyMat = useMemo(() => createMonopolyGlowMaterial('#fde047'), []);

  useEffect(() => {
    return () => {
      geos.coin.dispose();
      geos.confetti.dispose();
      geos.monopolyRing.dispose();
      monopolyMat.dispose();
    };
  }, [geos, monopolyMat]);

  const anyInJail = gameState.players.some((p) => !p.bankrupt && p.inJail);
  const jailTile = useMemo(() => getTileTransform(10), []);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }) => {
    monopolyMat.uniforms.uTime!.value = clock.elapsedTime;
    updateEffectsFrame(
      {
        ring: ringRef.current,
        ringMat: ringMatRef.current,
        coins: coinsRef.current,
        confetti: confettiRef.current,
        monopoly: monopolyRef.current,
        card: cardRef.current,
        cardFrontMat: cardFrontMatRef.current,
        jailBars: jailBarsRef.current,
      },
      useAnimationDirector.getState(),
      anyInJail,
      enabled,
      clock.elapsedTime,
      camera.position,
      dummy,
      colorObj,
    );
  });

  return (
    <group>
      {/* Jail Iron Bars at Tile 10 */}
      <group
        ref={jailBarsRef}
        position={[jailTile.position[0] + 0.28, TILE_SURFACE_Y, jailTile.position[2] - 0.05]}
        rotation={[0, jailTile.rotationY, 0]}
        visible={anyInJail}
      >
        {[-0.22, -0.07, 0.08, 0.23].map((x) => (
          <mesh key={x} position={[x, 0.2, -0.22]} castShadow>
            <cylinderGeometry args={[0.016, 0.016, 0.4, 6]} />
            <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
          </mesh>
        ))}
        <mesh position={[0, 0.38, -0.22]}>
          <boxGeometry args={[0.52, 0.035, 0.04]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>

      {enabled && (
        <>
          {/* Burst Ring */}
          <mesh ref={ringRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.35, 0.48, 28]} />
            <meshBasicMaterial
              ref={ringMatRef}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Gold Coin Arcs */}
          <instancedMesh
            ref={coinsRef}
            args={[geos.coin, undefined, MAX_COINS]}
            frustumCulled={false}
          >
            <meshStandardMaterial color="#facc15" metalness={0.88} roughness={0.16} />
          </instancedMesh>

          {/* Soft-Glow Monopoly Flash Shader Rings */}
          <instancedMesh
            ref={monopolyRef}
            args={[geos.monopolyRing, monopolyMat, MAX_MONOPOLY_RINGS]}
            frustumCulled={false}
          />

          {/* Celebration Confetti */}
          <instancedMesh
            ref={confettiRef}
            args={[geos.confetti, undefined, MAX_CONFETTI]}
            frustumCulled={false}
          >
            <meshStandardMaterial roughness={0.4} metalness={0.2} />
          </instancedMesh>

          {/* Card Flip */}
          <group ref={cardRef} visible={false}>
            <mesh castShadow>
              <boxGeometry args={[1.1, 0.02, 0.72]} />
              <meshStandardMaterial ref={cardFrontMatRef} color="#ea580c" roughness={0.4} />
            </mesh>
          </group>

          <FloatingBadgesLayer />
        </>
      )}
    </group>
  );
}
