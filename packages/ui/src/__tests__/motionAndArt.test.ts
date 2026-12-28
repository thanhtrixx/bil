import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import {
  type BauCuaArtKind,
  BauCuaMascotArt,
  ConfettiBurst,
  FlyLayerOverlay,
  GameCrestArt,
  type GameCrestKind,
} from '../primitives';

const BAU_CUA_KINDS: readonly BauCuaArtKind[] = ['bau', 'cua', 'tom', 'ca', 'ga', 'nai'];
const CREST_KINDS: readonly GameCrestKind[] = ['uno', 'bau-cua', 'lo-to', 'tien-len', 'xi-dach'];

describe('Illustrated SVG art pack', () => {
  it('renders accessible SVG medallions for all 6 Bau Cua mascots', () => {
    for (const kind of BAU_CUA_KINDS) {
      const el = BauCuaMascotArt({ kind, className: 'h-12 w-12' }) as ReactElement<
        Record<string, unknown>
      >;
      expect(el.type).toBe('svg');
      expect(el.props.viewBox).toBe('0 0 64 64');
      expect(el.props['aria-hidden']).toBe('true');
    }
  });

  it('renders unified SVG crests for all 5 2D tabletop games', () => {
    for (const kind of CREST_KINDS) {
      const el = GameCrestArt({ kind, className: 'h-8 w-8' }) as ReactElement<
        Record<string, unknown>
      >;
      expect(el.type).toBe('svg');
      expect(el.props.viewBox).toBe('0 0 64 64');
      expect(el.props['aria-hidden']).toBe('true');
    }
  });
});

describe('TableEffects & FlyLayer primitives', () => {
  it('renders deterministic confetti particles when active and null when inactive', () => {
    expect(ConfettiBurst({ theme: 'emerald', active: false })).toBeNull();
    const el = ConfettiBurst({ theme: 'crimson', active: true }) as ReactElement<{
      children: unknown[];
    }>;
    expect(el.props.children.length).toBe(24);
  });

  it('renders null FlyLayerOverlay when there are no active projectiles', () => {
    expect(FlyLayerOverlay({ items: [], onDone: () => undefined })).toBeNull();
  });
});
