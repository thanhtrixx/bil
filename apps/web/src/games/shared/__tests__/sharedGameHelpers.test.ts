import type { GenericRoomSnapshot, StandardCard } from '@bil/game-core';
import { PLAYER_COLORS } from '@bil/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateUserPreferences } from '../../../store/preferencesManager';
import {
  applyOfflineCommandWithRef,
  buildBaseSeatStripItem,
  buildOfflineMatchSeats,
  isRoomSeatHost,
  leaveActiveMatchToLobby,
  mapSessionToLobbyProps,
  mapSimpleSfx,
  resolveActiveGameView,
  resolveCalloutProps,
  resolveJuiceEvent,
  resolveTabletopQuality,
  toPlayingCardProps,
} from '../index';
import type { UseGameRoomSessionResult } from '../useGameRoomSession';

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

function makeRoomSnapshot(seats: GenericRoomSnapshot['seats']): GenericRoomSnapshot {
  return {
    roomCode: 'TEST23',
    gameId: 'uno',
    status: 'lobby',
    turnTimerSeconds: 25,
    gameConfig: {},
    seats,
    spectatorCount: 0,
    gameState: null,
    turnDeadlineMs: null,
    timerExtendedThisTurn: false,
    version: 1,
  };
}

function makeSessionStub(
  overrides: Partial<UseGameRoomSessionResult<{ round: number }>> = {},
): UseGameRoomSessionResult<{ round: number }> {
  return {
    room: null,
    view: null,
    playerId: 'p1',
    actorId: 'p1',
    isSpectator: false,
    isHost: false,
    status: 'disconnected',
    roomLive: false,
    errorMessage: null,
    setErrorMessage: vi.fn(),
    clearError: vi.fn(),
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    leaveRoom: vi.fn(),
    addBot: vi.fn(),
    removeSeat: vi.fn(),
    updateConfig: vi.fn(),
    startMatch: vi.fn(),
    sendCommand: vi.fn(),
    rematch: vi.fn(),
    ...overrides,
  };
}

describe('standardCardView helpers', () => {
  it('converts red and black StandardCards to PlayingCard props', () => {
    const heart: StandardCard = { id: 'H-A', suit: 'hearts', rank: 'A' };
    const spade: StandardCard = { id: 'S-10', suit: 'spades', rank: '10' };

    expect(toPlayingCardProps(heart)).toEqual({
      label: 'A♥',
      cornerLabel: 'A',
      sublabel: '♥',
      tone: 'red',
    });
    expect(toPlayingCardProps(spade)).toEqual({
      label: '10♠',
      cornerLabel: '10',
      sublabel: '♠',
      tone: 'neutral',
    });
  });

  it('maps domain events through single, array, and missing SFX entries', () => {
    type Ev = { type: 'START' } | { type: 'COMBO' } | { type: 'SILENT' };
    const events: Ev[] = [{ type: 'START' }, { type: 'SILENT' }, { type: 'COMBO' }];
    const sfx = mapSimpleSfx(events, {
      START: 'roundStart',
      COMBO: ['cardDeal', 'buzzer'],
    });
    expect(sfx).toEqual(['roundStart', 'cardDeal', 'buzzer']);
  });
});

describe('useGameJuice pure helpers', () => {
  it('normalizes ActiveJuiceCallout and falls back when absent', () => {
    expect(resolveCalloutProps(null, 'FALLBACK', 7, 'rose')).toEqual({
      text: 'FALLBACK',
      triggerKey: 7,
      tone: 'rose',
    });
    expect(resolveCalloutProps({ text: 'UNO!', key: 3, tone: 'gold' }, 'FALLBACK', 7)).toEqual({
      text: 'UNO!',
      triggerKey: 3,
      tone: 'gold',
    });
  });

  it('resolves static and dynamic juice rules cleanly', () => {
    type Ev = { type: 'HIT'; heavy: boolean; label: string };
    const dynamicRule = {
      sfx: (ev: Ev) => (ev.heavy ? (['cardDeal', 'buzzer'] as const) : 'cardDeal'),
      callout: (ev: Ev) => (ev.heavy ? ev.label : null),
      tone: 'rose' as const,
      shake: (ev: Ev) => ev.heavy,
      confetti: (ev: Ev) => ev.heavy,
    };

    expect(resolveJuiceEvent(dynamicRule, { type: 'HIT', heavy: true, label: 'BOOM!' })).toEqual({
      sfx: ['cardDeal', 'buzzer'],
      callout: { text: 'BOOM!', tone: 'rose' },
      shake: true,
      confetti: true,
    });
    expect(resolveJuiceEvent(dynamicRule, { type: 'HIT', heavy: false, label: 'BOOM!' })).toEqual({
      sfx: ['cardDeal'],
      callout: null,
      shake: false,
      confetti: false,
    });
    expect(
      resolveJuiceEvent({ callout: 'WIN', shake: true }, { type: 'HIT', heavy: false, label: '' }),
    ).toEqual({
      sfx: [],
      callout: { text: 'WIN', tone: 'gold' },
      shake: true,
      confetti: false,
    });
  });
});

describe('useGameRoomSession pure helpers', () => {
  it('detects whether playerId holds the host seat', () => {
    const room = makeRoomSnapshot([
      {
        seatIndex: 0,
        playerId: 'host-1',
        name: 'Host',
        avatar: 'tophat',
        color: '#ef4444',
        isBot: false,
        connected: true,
        isHost: true,
        afkConsecutiveTurns: 0,
        botTakeover: false,
      },
      {
        seatIndex: 1,
        playerId: 'guest-2',
        name: 'Guest',
        avatar: 'car',
        color: '#3b82f6',
        isBot: false,
        connected: true,
        isHost: false,
        afkConsecutiveTurns: 0,
        botTakeover: false,
      },
    ]);

    expect(isRoomSeatHost(room, 'host-1')).toBe(true);
    expect(isRoomSeatHost(room, 'guest-2')).toBe(false);
    expect(isRoomSeatHost(room, null)).toBe(false);
    expect(isRoomSeatHost(null, 'host-1')).toBe(false);
  });

  it('builds deterministic offline seats with human first and labeled bots', () => {
    const seats = buildOfflineMatchSeats(
      3,
      { id: 'g1', name: 'An', avatar: 'crown', color: PLAYER_COLORS[2] },
      'local-x',
      'ai-',
    );
    expect(seats).toHaveLength(3);
    expect(seats[0]).toEqual({
      id: 'local-x',
      name: 'An',
      isBot: false,
      avatar: 'crown',
      color: PLAYER_COLORS[2],
    });
    expect(seats[1]?.id).toBe('ai-1');
    expect(seats[1]?.isBot).toBe(true);
    expect(seats[2]?.id).toBe('ai-2');
    expect(seats[2]?.name).toContain('(Bot)');
  });

  it('applies offline commands through ref and reports errors without mutating ref', () => {
    const stateRef: { current: { count: number } | null } = { current: { count: 1 } };
    const setState = vi.fn();
    const setError = vi.fn();
    const clearError = vi.fn();
    const onEvents = vi.fn();

    const applyFn = (state: { count: number }, delta: number) =>
      delta > 0
        ? { ok: true as const, state: { count: state.count + delta }, events: [`+${delta}`] }
        : { ok: false as const, error: 'INVALID_DELTA' };

    applyOfflineCommandWithRef(stateRef, applyFn, 2, { setState, setError, clearError, onEvents });
    expect(stateRef.current).toEqual({ count: 3 });
    expect(clearError).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith({ count: 3 });
    expect(onEvents).toHaveBeenCalledWith(['+2']);

    applyOfflineCommandWithRef(stateRef, applyFn, -1, { setState, setError, clearError, onEvents });
    expect(stateRef.current).toEqual({ count: 3 });
    expect(setError).toHaveBeenCalledWith('INVALID_DELTA');

    stateRef.current = null;
    applyOfflineCommandWithRef(stateRef, applyFn, 5, { setState, setError, clearError, onEvents });
    expect(setState).toHaveBeenCalledTimes(1);
  });

  it('leaves online room when live or clears offline state and errors otherwise', () => {
    const offlineRef: { current: { count: number } | null } = { current: { count: 2 } };
    const setOfflineState = vi.fn();
    const leaveRoom = vi.fn();
    const clearError = vi.fn();

    leaveActiveMatchToLobby({ roomLive: true, leaveRoom, clearError }, offlineRef, setOfflineState);
    expect(leaveRoom).toHaveBeenCalledTimes(1);
    expect(offlineRef.current).toEqual({ count: 2 });

    leaveActiveMatchToLobby(
      { roomLive: false, leaveRoom, clearError },
      offlineRef,
      setOfflineState,
    );
    expect(offlineRef.current).toBeNull();
    expect(setOfflineState).toHaveBeenCalledWith(null);
    expect(clearError).toHaveBeenCalledTimes(1);
  });

  it('resolves active view from online room when live or projected offline state', () => {
    const project = (s: { secret: number }, localId: string) => ({
      round: s.secret,
      viewer: localId,
    });
    expect(
      resolveActiveGameView(true, { round: 9, viewer: 'p1' }, { secret: 1 }, project, 'loc'),
    ).toEqual({
      round: 9,
      viewer: 'p1',
    });
    expect(resolveActiveGameView(true, null, { secret: 1 }, project, 'loc')).toBeNull();
    expect(
      resolveActiveGameView(false, { round: 9, viewer: 'p1' }, { secret: 4 }, project, 'loc'),
    ).toEqual({
      round: 4,
      viewer: 'loc',
    });
    expect(resolveActiveGameView(false, null, null, project, 'loc')).toBeNull();
  });

  it('maps room session state and actions into shared lobby props', () => {
    const createRoom = vi.fn();
    const onBackToPortal = vi.fn();
    const onUiSound = vi.fn();
    const session = makeSessionStub({
      playerId: 'host-9',
      status: 'connected',
      errorMessage: 'ERR',
      createRoom,
    });

    const mapped = mapSessionToLobbyProps<{ round: number }, { maxRounds: number }>(
      session,
      onBackToPortal,
      onUiSound,
    );
    expect(mapped.onlinePlayerId).toBe('host-9');
    expect(mapped.connectionStatus).toBe('connected');
    expect(mapped.onlineError).toBe('ERR');
    expect(mapped.onBackToPortal).toBe(onBackToPortal);
    expect(mapped.onUiSound).toBe(onUiSound);
    mapped.onCreateOnlineRoom({ maxRounds: 10 });
    expect(createRoom).toHaveBeenCalledWith({ maxRounds: 10 });
  });
});

describe('GameTableHeader pure helpers', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  });

  it('builds normalized SeatStripItem fields including fallback avatar token', () => {
    const item = buildBaseSeatStripItem(
      { id: 'p2', name: 'Lan', avatar: 'not-a-token', color: '#10b981', isBot: true },
      'p2',
      'p1',
      '3/5',
    );
    expect(item).toEqual({
      id: 'p2',
      name: 'Lan',
      avatar: 'tophat',
      color: '#10b981',
      isActive: true,
      isLocal: false,
      isBot: true,
      badgeText: '3/5',
    });
  });

  it('uses saved preference quality when set and falls back to detector otherwise', () => {
    const detector = vi.fn(() => 'low' as const);
    expect(resolveTabletopQuality(detector)).toBe('low');
    expect(detector).toHaveBeenCalledTimes(1);

    updateUserPreferences({ quality: 'high' });
    expect(resolveTabletopQuality(detector)).toBe('high');
    expect(detector).toHaveBeenCalledTimes(1);
  });
});
