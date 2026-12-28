import { useEffect, useMemo } from 'react';
import { useAnimationDirector } from '../director/animationDirector';
import { Dice3D } from '../tabletop/Dice3D';
import { createPipDiceAtlasMaterial } from '../tabletop/diceTextures';
import { TILE_SURFACE_Y } from './boardLayout';

const MONOPOLY_DICE_REST_POSITIONS: readonly (readonly [number, number, number])[] = [
  [-0.55, TILE_SURFACE_Y + 0.2, 2.35],
  [0.2, TILE_SURFACE_Y + 0.2, 2.55],
];

const MONOPOLY_DICE_REST_YAWS: readonly number[] = [0.25, -0.3];

/** Interactive pair of beveled ivory 3D dice with recessed pips and damped bounce roll animation. */
export function DiceRig({
  canRoll = false,
  onRollDice,
}: {
  canRoll?: boolean;
  onRollDice?: () => void;
}) {
  const bundle = useMemo(() => createPipDiceAtlasMaterial(), []);

  useEffect(() => {
    return () => {
      bundle.dispose();
    };
  }, [bundle]);

  return (
    <Dice3D
      count={2}
      dieSize={0.4}
      restPositions={MONOPOLY_DICE_REST_POSITIONS}
      restYaws={MONOPOLY_DICE_REST_YAWS}
      material={bundle.material}
      surfaceY={TILE_SURFACE_Y}
      maxBounceHeight={0.85}
      rollSlideZ={-1.1}
      canInteract={canRoll}
      onClickDie={() => onRollDice?.()}
      getMotion={() => {
        const dice = useAnimationDirector.getState().dice;
        return {
          values: dice.values,
          rolling: dice.rolling,
          progress: dice.progress,
        };
      }}
      getIdleLiftY={(index, isHovered, reducedMotion) => {
        if (!canRoll) return 0;
        const breath = reducedMotion
          ? 0.04
          : Math.sin(performance.now() * 0.004 + index * 0.8) * 0.045 + 0.055;
        return breath + (isHovered ? 0.08 : 0);
      }}
    />
  );
}
