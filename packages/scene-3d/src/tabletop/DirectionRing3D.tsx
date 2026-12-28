import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

/** Props for the additive rotating directional chevron ring and optional active-seat indicator bead. */
export interface DirectionRing3DProps {
  radius: number;
  color: string;
  direction?: 1 | -1;
  activeSeatAngleRad?: number | null;
  surfaceY?: number;
  pulseIntensity?: number;
  speed?: number;
}

const RING_INNER_RATIO = 0.87;

const DIRECTION_RING_VERTEX = `
  varying vec2 vLocalPos;
  void main() {
    vLocalPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DIRECTION_RING_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uDirection;
  uniform float uInnerRadius;
  uniform float uOuterRadius;
  uniform float uPulseIntensity;
  uniform float uSpeed;
  varying vec2 vLocalPos;

  void main() {
    float r = length(vLocalPos);
    float band = clamp((r - uInnerRadius) / max(0.0001, uOuterRadius - uInnerRadius), 0.0, 1.0);
    float radialMask = smoothstep(0.0, 0.16, band) * smoothstep(1.0, 0.84, band);

    float theta = atan(vLocalPos.y, vLocalPos.x);
    float arcCount = 4.0;
    float chevronShift = abs(band - 0.5) * 0.42;
    float cycle = fract((theta * uDirection - uTime * uSpeed) * (arcCount / 6.2831853) + chevronShift);

    float arrowHead = smoothstep(0.76, 0.94, cycle) * smoothstep(1.0, 0.95, cycle);
    float sweepTail = smoothstep(0.32, 0.94, cycle) * 0.55;
    float rail = (smoothstep(0.14, 0.02, band) + smoothstep(0.86, 0.98, band)) * 0.28;
    float pulse = 0.86 + 0.14 * sin(uTime * 3.0);

    float alpha = clamp((arrowHead * 0.95 + sweepTail + rail) * radialMask * pulse * uPulseIntensity, 0.0, 0.92);
    vec3 col = mix(uColor, vec3(1.0, 0.98, 0.9), arrowHead * 0.48);
    gl_FragColor = vec4(col, alpha);
  }
`;

function createDirectionRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#ffffff') },
      uTime: { value: 0 },
      uDirection: { value: 1 },
      uInnerRadius: { value: RING_INNER_RATIO },
      uOuterRadius: { value: 1 },
      uPulseIntensity: { value: 1 },
      uSpeed: { value: 0.85 },
    },
    vertexShader: DIRECTION_RING_VERTEX,
    fragmentShader: DIRECTION_RING_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Renders a rotating additive chevron ring indicating turn direction plus an optional active-seat pointer bead. */
export function DirectionRing3D({
  radius,
  color,
  direction = 1,
  activeSeatAngleRad = null,
  surfaceY = 0.028,
  pulseIntensity = 1.0,
  speed = 0.85,
}: DirectionRing3DProps) {
  const beadRef = useRef<THREE.Mesh>(null);
  const timeRef = useRef(0);

  const ringGeo = useMemo(
    () => new THREE.RingGeometry(radius * RING_INNER_RATIO, radius, 96, 1),
    [radius],
  );
  const ringMat = useMemo(() => createDirectionRingMaterial(), []);
  const beadGeo = useMemo(() => new THREE.SphereGeometry(0.11, 16, 12), []);
  const beadMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    ringMat.uniforms.uColor!.value.set(color);
    ringMat.uniforms.uDirection!.value = direction;
    ringMat.uniforms.uInnerRadius!.value = radius * RING_INNER_RATIO;
    ringMat.uniforms.uOuterRadius!.value = radius;
    ringMat.uniforms.uPulseIntensity!.value = pulseIntensity;
    ringMat.uniforms.uSpeed!.value = speed;
    beadMat.color.set(color);
  }, [ringMat, beadMat, radius, color, direction, pulseIntensity, speed]);

  useEffect(() => () => ringGeo.dispose(), [ringGeo]);
  useEffect(() => () => ringMat.dispose(), [ringMat]);
  useEffect(() => () => beadGeo.dispose(), [beadGeo]);
  useEffect(() => () => beadMat.dispose(), [beadMat]);

  useFrame((_, delta) => {
    timeRef.current += Math.min(delta, 0.08);
    ringMat.uniforms.uTime!.value = timeRef.current;

    const bead = beadRef.current;
    if (bead && activeSeatAngleRad !== null) {
      const orbitR = radius * ((RING_INNER_RATIO + 1) * 0.5);
      bead.position.set(
        Math.cos(activeSeatAngleRad) * orbitR,
        surfaceY + 0.075 + Math.sin(timeRef.current * 4.2) * 0.018,
        Math.sin(activeSeatAngleRad) * orbitR,
      );
      const pulseScale = 0.92 + Math.sin(timeRef.current * 4.2) * 0.14;
      bead.scale.setScalar(pulseScale);
    }
  });

  return (
    <group>
      <mesh
        geometry={ringGeo}
        material={ringMat}
        position={[0, surfaceY, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={2}
      />
      {activeSeatAngleRad !== null ? (
        <mesh ref={beadRef} geometry={beadGeo} material={beadMat} renderOrder={3} />
      ) : null}
    </group>
  );
}
