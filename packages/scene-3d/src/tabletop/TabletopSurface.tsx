import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  acquireProceduralTextures,
  getBaizeFeltTextures,
  getContactShadowTexture,
  getWalnutWoodTextures,
  releaseProceduralTextures,
} from '../board/proceduralTextureFactory';

/** Props for the beveled walnut-framed PBR baize tabletop surface. */
export interface TabletopSurfaceProps {
  width: number;
  depth: number;
  surfaceY?: number;
  feltColor?: string;
  frameWidth?: number;
  frameHeight?: number;
  brassTrim?: boolean;
}

/** Beveled dark walnut frame with PBR felt tabletop mat, soft contact AO shadow, and optional brass corner trims. */
export function TabletopSurface({
  width,
  depth,
  surfaceY = 0,
  feltColor = '#0f2b20',
  frameWidth = 0.48,
  frameHeight = 0.24,
  brassTrim = false,
}: TabletopSurfaceProps) {
  const walnut = useMemo(() => getWalnutWoodTextures(), []);
  const baize = useMemo(() => getBaizeFeltTextures(), []);
  const contactShadow = useMemo(() => getContactShadowTexture(), []);

  const feltMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: feltColor,
        bumpMap: baize.bumpMap,
        bumpScale: 0.022,
        roughness: 0.88,
        metalness: 0.03,
      }),
    [feltColor, baize],
  );

  const walnutMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: walnut.map,
        bumpMap: walnut.bumpMap,
        roughnessMap: walnut.roughnessMap,
        bumpScale: 0.022,
        roughness: 0.62,
        metalness: 0.08,
      }),
    [walnut],
  );

  useEffect(() => {
    acquireProceduralTextures();
    return () => {
      feltMat.dispose();
      walnutMat.dispose();
      releaseProceduralTextures();
    };
  }, [feltMat, walnutMat]);

  const outerW = width + frameWidth * 2;
  const outerD = depth + frameWidth * 2;
  const railY = surfaceY + frameHeight * 0.16;
  const railSpecs: readonly {
    key: string;
    pos: [number, number, number];
    size: [number, number, number];
  }[] = [
    {
      key: 'n',
      pos: [0, railY, -(depth + frameWidth) / 2],
      size: [outerW, frameHeight, frameWidth],
    },
    {
      key: 's',
      pos: [0, railY, (depth + frameWidth) / 2],
      size: [outerW, frameHeight, frameWidth],
    },
    {
      key: 'w',
      pos: [-(width + frameWidth) / 2, railY, 0],
      size: [frameWidth, frameHeight, depth],
    },
    { key: 'e', pos: [(width + frameWidth) / 2, railY, 0], size: [frameWidth, frameHeight, depth] },
  ];

  return (
    <group>
      {/* Tabletop recessed felt surface */}
      <mesh position={[0, surfaceY - 0.04, 0]} receiveShadow material={feltMat}>
        <boxGeometry args={[width, 0.08, depth]} />
      </mesh>

      {/* Soft contact AO shadow grounding the frame */}
      <mesh position={[0, surfaceY - 0.19, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[outerW + 2.2, outerD + 2.2]} />
        <meshBasicMaterial map={contactShadow} transparent opacity={0.62} depthWrite={false} />
      </mesh>

      {/* Walnut outer rail frame */}
      <group>
        {railSpecs.map((r) => (
          <mesh key={r.key} position={r.pos} castShadow receiveShadow material={walnutMat}>
            <boxGeometry args={r.size} />
          </mesh>
        ))}
      </group>

      {brassTrim && (
        <group>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz]) => (
            <mesh
              key={`${sx}-${sz}`}
              position={[
                sx! * (width / 2 + frameWidth * 0.5),
                railY + frameHeight * 0.5 + 0.008,
                sz! * (depth / 2 + frameWidth * 0.5),
              ]}
            >
              <boxGeometry args={[frameWidth * 0.92, 0.018, frameWidth * 0.92]} />
              <meshStandardMaterial color="#d4a017" metalness={0.86} roughness={0.24} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}
