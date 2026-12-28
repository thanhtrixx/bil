import * as THREE from 'three';

const TILE_GLOW_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TILE_GLOW_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    vec2 edge = min(vUv, 1.0 - vUv);
    float d = min(edge.x, edge.y);

    // Crisp bright inner rim + soft inward bloom falloff
    float rim = smoothstep(0.11, 0.015, d);
    float halo = smoothstep(0.26, 0.0, d) * 0.42;

    // Gentle traveling shimmer around perimeter
    float sweep = 0.84 + 0.16 * sin(uTime * 3.4 + (vUv.x + vUv.y) * 6.2831);
    float alpha = clamp((rim * 0.92 + halo) * sweep * uIntensity, 0.0, 0.95);

    vec3 col = mix(uColor, vec3(1.0, 0.98, 0.9), rim * 0.35);
    gl_FragColor = vec4(col, alpha);
  }
`;

const INSTANCED_GLOW_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING
      vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    #else
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    #endif
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MONOPOLY_GLOW_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 edge = min(vUv, 1.0 - vUv);
    float d = min(edge.x, edge.y);
    float rim = smoothstep(0.12, 0.01, d);
    float wash = smoothstep(0.32, 0.0, d) * 0.24;
    float pulse = 0.72 + 0.28 * sin(uTime * 2.4 + (vUv.x - vUv.y) * 5.0);
    float alpha = clamp((rim * 0.75 + wash) * pulse, 0.0, 0.82);
    vec3 col = mix(uColor, vec3(1.0, 0.97, 0.82), rim * 0.45);
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Creates a soft-glowing perimeter highlight ShaderMaterial for selected or hovered tabletop tiles/zones. */
export function createTileGlowMaterial(color: string, intensity = 1.0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uIntensity: { value: intensity },
    },
    vertexShader: TILE_GLOW_VERTEX,
    fragmentShader: TILE_GLOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Creates an instanced shimmering golden border ShaderMaterial for highlighted tabletop zones or Monopoly street groups. */
export function createMonopolyGlowMaterial(color = '#f59e0b'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
    },
    vertexShader: INSTANCED_GLOW_VERTEX,
    fragmentShader: MONOPOLY_GLOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
