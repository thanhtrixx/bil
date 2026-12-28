import { clamp, nextMulberry32 } from '@bil/shared';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

/** Single zone entry describing a chip stack's world position, value, and optional color palette. */
export interface ChipStackEntry {
  id: string;
  position: readonly [number, number, number];
  amount: number;
  unitValue?: number;
  color?: string;
}

/** Props for the single-draw-call instanced poker/Tết chip stack renderer. */
export interface ChipStack3DProps {
  stacks: readonly ChipStackEntry[];
  surfaceY?: number;
  chipRadius?: number;
  chipHeight?: number;
  maxChipsPerStack?: number;
  maxTotalChips?: number;
}

const DEFAULT_CHIP_COLORS = ['#eab308', '#dc2626', '#059669', '#f59e0b', '#e11d48'] as const;

function quantizeChipCount(amount: number, unitValue: number, maxPerStack: number): number {
  if (amount <= 0) return 0;
  const scaled = Math.ceil(Math.sqrt(amount / Math.max(1, unitValue)) * 1.45);
  return clamp(scaled, 1, maxPerStack);
}

function resolveChipColor(amount: number, customColor: string | undefined, level: number): string {
  if (customColor) return customColor;
  if (amount >= 500) return level % 2 === 0 ? '#facc15' : '#b91c1c';
  if (amount >= 200) return level % 2 === 0 ? '#e11d48' : '#fef3c7';
  if (amount >= 100) return level % 2 === 0 ? '#10b981' : '#f59e0b';
  return DEFAULT_CHIP_COLORS[level % DEFAULT_CHIP_COLORS.length]!;
}

interface ChipWriteState {
  mesh: THREE.InstancedMesh;
  dummy: THREE.Object3D;
  color: THREE.Color;
  seed: number;
  instanceIdx: number;
  surfaceY: number;
  chipRadius: number;
  chipHeight: number;
  maxChipsPerStack: number;
  maxTotalChips: number;
}

function writeSingleChipStack(state: ChipWriteState, stack: ChipStackEntry): void {
  const chipCount = quantizeChipCount(stack.amount, stack.unitValue ?? 25, state.maxChipsPerStack);
  for (let level = 0; level < chipCount && state.instanceIdx < state.maxTotalChips; level++) {
    const jxStep = nextMulberry32(state.seed);
    state.seed = jxStep.nextState;
    const jzStep = nextMulberry32(state.seed);
    state.seed = jzStep.nextState;

    const jx = (jxStep.value - 0.5) * state.chipRadius * 0.18;
    const jz = (jzStep.value - 0.5) * state.chipRadius * 0.18;
    const py = state.surfaceY + state.chipHeight * 0.5 + level * (state.chipHeight * 1.04);

    state.dummy.position.set(stack.position[0] + jx, py, stack.position[2] + jz);
    state.dummy.rotation.set(0, jxStep.value * Math.PI, 0);
    state.dummy.scale.setScalar(1);
    state.dummy.updateMatrix();
    state.mesh.setMatrixAt(state.instanceIdx, state.dummy.matrix);

    state.color.set(resolveChipColor(stack.amount, stack.color, level));
    state.mesh.setColorAt(state.instanceIdx, state.color);
    state.instanceIdx++;
  }
}

/** Renders tactile beveled betting chip stacks across multiple tabletop zones in a single InstancedMesh draw call. */
export function ChipStack3D({
  stacks,
  surfaceY = 0.03,
  chipRadius = 0.16,
  chipHeight = 0.042,
  maxChipsPerStack = 14,
  maxTotalChips = 96,
}: ChipStack3DProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const chipGeo = useMemo(
    () => new THREE.CylinderGeometry(chipRadius, chipRadius * 0.96, chipHeight, 16),
    [chipRadius, chipHeight],
  );
  const chipMat = useMemo(
    () => new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.38 }),
    [],
  );

  useEffect(() => {
    return () => {
      chipGeo.dispose();
      chipMat.dispose();
    };
  }, [chipGeo, chipMat]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const state: ChipWriteState = {
      mesh,
      dummy: new THREE.Object3D(),
      color: new THREE.Color(),
      seed: 104729,
      instanceIdx: 0,
      surfaceY,
      chipRadius,
      chipHeight,
      maxChipsPerStack,
      maxTotalChips,
    };

    for (const stack of stacks) {
      writeSingleChipStack(state, stack);
    }

    mesh.count = state.instanceIdx;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [stacks, surfaceY, chipRadius, chipHeight, maxChipsPerStack, maxTotalChips]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[chipGeo, chipMat, maxTotalChips]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}
