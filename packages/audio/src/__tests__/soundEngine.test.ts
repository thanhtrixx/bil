import type { DomainEvent } from '@bil/engine';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type SoundEffectId, soundEngine } from '../index';

const NEW_SFX_IDS: readonly SoundEffectId[] = [
  'cardDeal',
  'cardShuffle',
  'chipClink',
  'piecePlace',
  'buzzer',
  'countdownTick',
  'roundStart',
];

function createMockAudioContext() {
  const createdOscillators: Array<{
    type: string;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
  }> = [];

  class MockAudioContext {
    state = 'running';
    currentTime = 1.0;
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    suspend = vi.fn().mockResolvedValue(undefined);

    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      createdOscillators.push(osc);
      return osc;
    }

    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
    }
  }

  return { MockAudioContext, createdOscillators };
}

describe('soundEngine', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    soundEngine.setSfxVolume(0.6);
    soundEngine.setBgmVolume(0.25);
    soundEngine.setSfxMuted(false);
    soundEngine.setBgmMuted(false);
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('clamps out-of-range volumes and ignores NaN values', () => {
    soundEngine.setSfxVolume(-0.5);
    expect(soundEngine.getAudioSettings().sfxVolume).toBe(0);

    soundEngine.setSfxVolume(2.5);
    expect(soundEngine.getAudioSettings().sfxVolume).toBe(1);

    soundEngine.setSfxVolume(0.42);
    soundEngine.setSfxVolume(Number.NaN);
    expect(soundEngine.getAudioSettings().sfxVolume).toBe(0.42);

    soundEngine.setBgmVolume(-0.5);
    expect(soundEngine.getAudioSettings().bgmVolume).toBe(0);

    soundEngine.setBgmVolume(2.5);
    expect(soundEngine.getAudioSettings().bgmVolume).toBe(1);

    soundEngine.setBgmVolume(0.35);
    soundEngine.setBgmVolume(Number.NaN);
    expect(soundEngine.getAudioSettings().bgmVolume).toBe(0.35);
  });

  it('returns a defensive copy from getAudioSettings()', () => {
    const snapshot = soundEngine.getAudioSettings();
    snapshot.sfxVolume = 0.99;
    expect(soundEngine.getAudioSettings().sfxVolume).toBe(0.6);
  });

  it('safely no-ops play() and playForEvents() in headless Node without AudioContext', () => {
    const events: DomainEvent[] = [
      { type: 'DICE_ROLLED', playerId: 'p1', dice: [3, 3], isDoubles: true },
      { type: 'PROPERTY_BOUGHT', playerId: 'p1', tileIndex: 1, price: 60 },
      { type: 'HOUSE_BUILT', playerId: 'p1', tileIndex: 1, houses: 5, cost: 50 },
    ];

    expect(() => soundEngine.play('uiClick')).not.toThrow();
    expect(() => soundEngine.playForEvents(events)).not.toThrow();
    for (const id of NEW_SFX_IDS) {
      expect(() => soundEngine.play(id)).not.toThrow();
    }
  });

  it('creates and starts oscillators for each new multi-genre SFX ID', () => {
    const { MockAudioContext, createdOscillators } = createMockAudioContext();
    (globalThis as { window?: unknown }).window = { AudioContext: MockAudioContext };

    for (const id of NEW_SFX_IDS) {
      const before = createdOscillators.length;
      soundEngine.play(id);
      const added = createdOscillators.slice(before);
      expect(added.length, `expected oscillators for ${id}`).toBeGreaterThan(0);
      for (const osc of added) {
        expect(osc.start).toHaveBeenCalledTimes(1);
        expect(osc.stop).toHaveBeenCalledTimes(1);
        expect(osc.connect).toHaveBeenCalledTimes(1);
      }
    }
  });
});
