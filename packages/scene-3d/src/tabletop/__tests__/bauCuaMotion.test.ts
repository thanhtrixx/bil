import { describe, expect, it } from 'vitest';
import {
  BAU_CUA_BOWL_HEIGHT,
  BAU_CUA_BOWL_RADIUS,
  BAU_CUA_DICE_REST_POSITIONS,
  BAU_CUA_DIE_SIZE,
  BAU_CUA_PLATE_POS,
  computeBauCuaBowlPose,
} from '../_internal/bauCuaMotion';

describe('bauCuaMotion', () => {
  it('keeps the lowest tilted bowl rim above the table across all open progress values', () => {
    for (let i = 0; i <= 10; i++) {
      const pose = computeBauCuaBowlPose({
        phase: i === 10 ? 'revealed' : 'closed',
        shakeProgress: 1,
        openProgress: i / 10,
        dragPeek: 0,
      });
      const rx = pose.rotation[0];
      const rz = pose.rotation[2];
      const rimDrop = BAU_CUA_BOWL_RADIUS * Math.hypot(Math.sin(rz), Math.sin(rx) * Math.cos(rz));
      expect(pose.position[1] - rimDrop).toBeGreaterThanOrEqual(0.059);
    }
    const revealed = computeBauCuaBowlPose({
      phase: 'revealed',
      shakeProgress: 1,
      openProgress: 1,
      dragPeek: 0,
    });
    expect(revealed.position[0]).toBeLessThan(-1.5);
  });

  it('keeps all three dice comfortably inside the closed bowl dome during shake bounce', () => {
    const halfDiagXZ = (BAU_CUA_DIE_SIZE * Math.SQRT2) / 2;
    const maxBounce = 0.22;
    const maxSway = 0.05;
    const maxSlide = 0.08;
    const halfDiag3D = (BAU_CUA_DIE_SIZE * Math.sqrt(3)) / 2;

    for (const [x, , z] of BAU_CUA_DICE_REST_POSITIONS) {
      const radialWorst = Math.hypot(x - BAU_CUA_PLATE_POS[0], z - BAU_CUA_PLATE_POS[2]);
      const outerCornerR = radialWorst + halfDiagXZ + Math.hypot(maxSway, maxSlide);
      expect(outerCornerR).toBeLessThan(BAU_CUA_BOWL_RADIUS);
      const domeHeight =
        BAU_CUA_BOWL_HEIGHT * Math.sqrt(1 - (outerCornerR / BAU_CUA_BOWL_RADIUS) ** 2);
      const maxDieTop = BAU_CUA_DIE_SIZE / 2 + maxBounce + halfDiag3D;
      expect(maxDieTop).toBeLessThan(domeHeight);
    }
  });
});
