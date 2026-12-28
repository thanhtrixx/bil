import { assertGameInvariants } from '@bil/engine';
import { describe, expect, it } from 'vitest';
import {
  getBuildingPositions,
  getTileIndexFromWorldPoint,
  getTileTransform,
  getTokenSlotPosition,
  TILE_SURFACE_Y,
  tileLocalToWorld,
} from '../board/boardLayout';
import { getTileAtlasUV } from '../board/tileTextureFactory';
import { buildDebugScenario, type DebugScenarioId } from '../harness/scenarios';
import { computeBudgetedMaxDpr, QUALITY_PRESETS } from '../quality/qualityConfig';

describe('boardLayout pure geometry', () => {
  it('computes corner and edge tile transforms with index wrapping', () => {
    const go = getTileTransform(0);
    expect(go.isCorner).toBe(true);
    expect(go.width).toBe(1.5);
    expect(go.depth).toBe(1.5);
    expect(go.position).toEqual([5.25, TILE_SURFACE_Y, 5.25]);

    const edge = getTileTransform(1);
    expect(edge.isCorner).toBe(false);
    expect(edge.width).toBe(1.0);
    expect(edge.depth).toBe(1.5);
    expect(edge.rotationY).toBe(0);

    expect(getTileTransform(40)).toEqual(go);
    expect(getTileTransform(-1)).toEqual(getTileTransform(39));
  });

  it('converts tile-local coordinates to world space with optional Y offset', () => {
    const tile0 = getTileTransform(0);
    expect(tileLocalToWorld(tile0, 0, 0)).toEqual(tile0.position);
    expect(tileLocalToWorld(tile0, 0, 0, 0.25)).toEqual([5.25, TILE_SURFACE_Y + 0.25, 5.25]);

    const tile10 = getTileTransform(10); // rotationY = -PI/2
    const [wx, wy, wz] = tileLocalToWorld(tile10, 0, 1);
    expect(wx).toBeCloseTo(tile10.position[0] - 1, 6);
    expect(wy).toBe(TILE_SURFACE_Y);
    expect(wz).toBeCloseTo(tile10.position[2], 6);
  });

  it('maps world points inside the track back to their tileIndex and returns null outside', () => {
    for (let i = 0; i < 40; i++) {
      const t = getTileTransform(i);
      expect(getTileIndexFromWorldPoint(t.position[0], t.position[2])).toBe(i);
    }
    expect(getTileIndexFromWorldPoint(0, 0)).toBeNull();
    expect(getTileIndexFromWorldPoint(7, 7)).toBeNull();
  });

  it('computes building positions for 0-4 houses and hotels', () => {
    expect(getBuildingPositions(1, 0).positions).toHaveLength(0);

    const threeHouses = getBuildingPositions(1, 3);
    expect(threeHouses.isHotel).toBe(false);
    expect(threeHouses.positions).toHaveLength(3);

    const hotel = getBuildingPositions(1, 5);
    expect(hotel.isHotel).toBe(true);
    expect(hotel.positions).toHaveLength(1);
  });

  it('computes distinct token slot positions for Jail vs Just Visiting and multi-token tiles', () => {
    const inJail = getTokenSlotPosition(10, 0, 1, true);
    const justVisiting = getTokenSlotPosition(10, 0, 1, false);
    expect(inJail).not.toEqual(justVisiting);

    const slot0 = getTokenSlotPosition(5, 0, 3, false);
    const slot1 = getTokenSlotPosition(5, 1, 3, false);
    expect(slot0).not.toEqual(slot1);
  });

  it('computes valid non-overlapping padded UV rectangles for all 40 atlas tiles', () => {
    for (let i = 0; i < 40; i++) {
      const { u0, v0, u1, v1 } = getTileAtlasUV(i);
      expect(u0).toBeGreaterThan(0);
      expect(u1).toBeLessThan(1);
      expect(u1).toBeGreaterThan(u0);
      expect(v0).toBeGreaterThan(0);
      expect(v1).toBeLessThan(1);
      expect(v1).toBeGreaterThan(v0);
    }
    expect(getTileAtlasUV(40)).toEqual(getTileAtlasUV(0));
    expect(getTileAtlasUV(-1)).toEqual(getTileAtlasUV(39));
  });
});

describe('qualityConfig computeBudgetedMaxDpr', () => {
  it('clamps budgeted DPR between preset min and max bounds', () => {
    const preset = QUALITY_PRESETS.high; // dpr: [1, 1.75], maxPixels: 3_686_400
    expect(computeBudgetedMaxDpr(preset, 320, 240)).toBe(preset.dpr[1]);
    expect(computeBudgetedMaxDpr(preset, 3840, 2160)).toBe(preset.dpr[0]);

    const mid = computeBudgetedMaxDpr(preset, 1440, 900);
    expect(mid).toBeGreaterThanOrEqual(preset.dpr[0]);
    expect(mid).toBeLessThanOrEqual(preset.dpr[1]);
  });
});

describe('debug scenarios invariants', () => {
  const SCENARIOS: DebugScenarioId[] = [
    'overview-vietnam',
    'overview-international',
    'midgame-hotels',
    'auction-active',
    'trade-modal',
    'bankruptcy-debt',
    'gameover-summary',
  ];

  it.each(SCENARIOS)('scenario %s satisfies all engine invariants', (id: DebugScenarioId) => {
    const state = buildDebugScenario(id);
    expect(() => assertGameInvariants(state)).not.toThrow();
  });
});
