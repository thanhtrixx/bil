import { afterEach, describe, expect, it } from 'vitest';
import {
  BOT_PERSONALITIES,
  clamp,
  cycleNext,
  formatMoney,
  MAP_IDS,
  nextMulberry32,
  ONLINE_EMOTES,
  PLAYER_COLORS,
  readStoredJson,
  removeStoredKey,
  TOKEN_KINDS,
  writeStoredJson,
} from '../index';

function installWindowStorage(storage: Storage): void {
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    configurable: true,
    writable: true,
  });
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('formatMoney', () => {
  it('formats positive, zero, and negative amounts with custom currency symbols', () => {
    expect(formatMoney(1500, '$')).toBe('$1,500');
    expect(formatMoney(0, '$')).toBe('$0');
    expect(formatMoney(-250, '₫')).toBe('-₫250');
    expect(formatMoney(1000, '€')).toBe('€1,000');
  });

  it('supports signed option for positive, zero, and negative values', () => {
    expect(formatMoney(300, '$', { signed: true })).toBe('+$300');
    expect(formatMoney(0, '$', { signed: true })).toBe('$0');
    expect(formatMoney(-120, '$', { signed: true })).toBe('-$120');
  });
});

describe('cycleNext', () => {
  it('advances to the next element and wraps around at the end', () => {
    const items = ['a', 'b', 'c'] as const;
    expect(cycleNext(items, 'a')).toBe('b');
    expect(cycleNext(items, 'b')).toBe('c');
    expect(cycleNext(items, 'c')).toBe('a');
  });

  it('handles single-element, missing-element, and empty arrays', () => {
    expect(cycleNext(['only'], 'only')).toBe('only');
    expect(cycleNext(['x', 'y'], 'missing')).toBe('x');
    expect(cycleNext([], 'fallback')).toBe('fallback');
  });
});

describe('storage helpers', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

  afterEach(() => {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  });

  it('returns null and no-ops safely when window is undefined (SSR)', () => {
    delete (globalThis as { window?: unknown }).window;
    expect(readStoredJson('k')).toBeNull();
    expect(() => writeStoredJson('k', { a: 1 })).not.toThrow();
    expect(() => removeStoredKey('k')).not.toThrow();
  });

  it('reads, writes, and removes valid JSON values', () => {
    const storage = createMemoryStorage();
    installWindowStorage(storage);

    writeStoredJson('prefs', { volume: 0.5, muted: false });
    expect(readStoredJson<{ volume: number; muted: boolean }>('prefs')).toEqual({
      volume: 0.5,
      muted: false,
    });

    removeStoredKey('prefs');
    expect(readStoredJson('prefs')).toBeNull();
  });

  it('returns null for malformed JSON', () => {
    const storage = createMemoryStorage();
    storage.setItem('broken', '{not-json');
    installWindowStorage(storage);

    expect(readStoredJson('broken')).toBeNull();
  });

  it('swallows storage quota and access errors gracefully', () => {
    const throwingStorage = {
      ...createMemoryStorage(),
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
      removeItem() {
        throw new Error('SecurityError');
      },
    } satisfies Storage;
    installWindowStorage(throwingStorage);

    expect(readStoredJson('any')).toBeNull();
    expect(() => writeStoredJson('any', { big: true })).not.toThrow();
    expect(() => removeStoredKey('any')).not.toThrow();
  });
});

describe('canonical constants', () => {
  it('exposes non-empty unique canonical tuples', () => {
    expect(MAP_IDS).toEqual(['vietnam', 'international']);
    expect(TOKEN_KINDS).toEqual(['tophat', 'car', 'ship', 'crown', 'rocket', 'gem']);
    expect(BOT_PERSONALITIES).toEqual(['conservative', 'balanced', 'aggressive']);
    expect(PLAYER_COLORS).toHaveLength(6);
    expect(new Set(PLAYER_COLORS).size).toBe(6);
    expect(ONLINE_EMOTES.length).toBeGreaterThanOrEqual(6);
    expect(new Set(ONLINE_EMOTES).size).toBe(ONLINE_EMOTES.length);
  });
});

describe('clamp', () => {
  it('returns value when within [min, max] and clamps out-of-range values', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(0, 0, 10)).toBe(0);
    expect(clamp(10, 0, 10)).toBe(10);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it('prefers min when max < min', () => {
    expect(clamp(5, 10, 2)).toBe(10);
    expect(clamp(0, 10, 2)).toBe(10);
    expect(clamp(20, 10, 2)).toBe(10);
  });
});

describe('nextMulberry32', () => {
  it('produces deterministic [0, 1) floats and uint32 nextState values', () => {
    const first = nextMulberry32(0x6d2b79f5);
    const repeat = nextMulberry32(0x6d2b79f5);
    expect(first).toEqual(repeat);
    expect(first.value).toBeGreaterThanOrEqual(0);
    expect(first.value).toBeLessThan(1);
    expect(Number.isInteger(first.nextState)).toBe(true);
    expect(first.nextState).toBeGreaterThanOrEqual(0);
    expect(first.nextState).toBeLessThanOrEqual(0xffffffff);

    let state = 12345;
    for (let i = 0; i < 20; i++) {
      const step = nextMulberry32(state);
      expect(step.value).toBeGreaterThanOrEqual(0);
      expect(step.value).toBeLessThan(1);
      expect(step.nextState >>> 0).toBe(step.nextState);
      state = step.nextState;
    }
  });
});
