import { createInitialState, DEFAULT_HOUSE_RULES, type DomainEvent } from '@bil/engine';
import type { GenericRoomSnapshot } from '@bil/game-core';
import { PLAYER_COLORS, type UserPreferences } from '@bil/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deriveEventFeedback } from '../_internal/eventFeedback';
import { toMonopolyRoomSnapshot } from '../_internal/onlineSlice';
import { loadGuestProfile, saveGuestProfile } from '../guestProfileManager';
import {
  loadUserPreferences,
  saveUserPreferences,
  updateUserPreferences,
} from '../preferencesManager';
import {
  deleteSlot,
  exportSlotJson,
  importSaveJson,
  listSaveSlots,
  loadSlotWithEvents,
  saveToSlot,
} from '../saveManager';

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

function makeTestState() {
  return createInitialState({
    mapId: 'vietnam',
    seed: 123,
    players: [
      { id: 'p1', name: 'An', isBot: false, token: 'tophat', color: '#ef4444' },
      { id: 'p2', name: 'Bot', isBot: true, token: 'car', color: '#3b82f6' },
    ],
  }).state;
}

describe('saveManager', () => {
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

  it('saves, lists, loads with events, exports, and deletes slots', () => {
    const state = makeTestState();
    const events: DomainEvent[] = [{ type: 'GAME_STARTED', mapId: 'vietnam', seed: 123 }];

    const afterSave = saveToSlot('slot-1', state, 'My Match', events);
    expect(afterSave['slot-1']?.name).toBe('My Match');
    expect(afterSave['slot-2']).toBeNull();

    const listed = listSaveSlots();
    expect(listed['slot-1']?.turnNumber).toBe(1);

    const loaded = loadSlotWithEvents('slot-1');
    expect(loaded?.state.seed).toBe(123);
    expect(loaded?.events).toEqual(events);

    const exported = exportSlotJson('slot-1');
    expect(exported).not.toBeNull();
    const imported = importSaveJson(exported!);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.state.mapId).toBe('vietnam');
    }

    const afterDelete = deleteSlot('slot-1');
    expect(afterDelete['slot-1']).toBeNull();
    expect(loadSlotWithEvents('slot-1')).toBeNull();
    expect(exportSlotJson('slot-1')).toBeNull();
  });

  it('migrates legacy bil:autosave:v1 when bil:saves:v1 is absent', () => {
    const state = makeTestState();
    storage.setItem('bil:autosave:v1', JSON.stringify(state));

    const slots = listSaveSlots();
    expect(slots.autosave?.name).toBe('Auto-Save');
    expect(loadSlotWithEvents('autosave')?.state.seed).toBe(123);
    expect(storage.getItem('bil:saves:v1')).not.toBeNull();
  });

  it('rejects malformed JSON and invalid save shapes in importSaveJson', () => {
    expect(importSaveJson('{bad-json')).toEqual({ ok: false, error: 'Invalid JSON' });
    expect(importSaveJson(JSON.stringify({ version: 99 }))).toEqual({
      ok: false,
      error: 'Invalid save format',
    });
  });
});

describe('preferencesManager', () => {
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

  it('saves and loads user preferences', () => {
    const prefs: UserPreferences = {
      language: 'en',
      quality: 'high',
      audio: { sfxVolume: 0.7, bgmVolume: 0.4, sfxMuted: false, bgmMuted: true },
      autoCamera: true,
      botChatterEnabled: true,
      fastForwardBots: false,
      autoEndTurn: false,
      nonBlockingTrades: true,
      showDiceRangePreview: true,
      userSpeed: 'fast',
      passAndPlayGate: false,
    };

    saveUserPreferences(prefs);
    expect(loadUserPreferences()).toEqual(prefs);
  });

  it('migrates legacy bil:audio:v1 and removes the legacy key', () => {
    const legacyAudio = { sfxVolume: 0.6, bgmVolume: 0.3, sfxMuted: true, bgmMuted: false };
    storage.setItem('bil:audio:v1', JSON.stringify(legacyAudio));

    const loaded = loadUserPreferences();
    expect(loaded.audio).toEqual(legacyAudio);
    expect(storage.getItem('bil:audio:v1')).toBeNull();
  });

  it('merges partial preference updates without wiping unrelated keys', () => {
    updateUserPreferences({ language: 'en' });
    updateUserPreferences({
      audio: { sfxVolume: 0.5, bgmVolume: 0.2, sfxMuted: true, bgmMuted: true },
    });

    expect(loadUserPreferences()).toEqual({
      language: 'en',
      audio: { sfxVolume: 0.5, bgmVolume: 0.2, sfxMuted: true, bgmMuted: true },
    });
  });
});

describe('guestProfileManager', () => {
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

  it('creates and persists a default guest profile when missing or invalid', () => {
    storage.setItem('bil_guest_profile_v1', JSON.stringify({ id: '', name: '' }));

    const profile = loadGuestProfile();
    expect(profile.id.length).toBeGreaterThan(0);
    expect(profile.name).toBe('Minh');
    expect(profile.avatar).toBe('tophat');
    expect(profile.color).toBe(PLAYER_COLORS[0]);
    expect(loadGuestProfile()).toEqual(profile);
  });

  it('trims and clamps name, validates avatar, and falls back empty color', () => {
    const saved = saveGuestProfile({
      id: 'guest-1',
      name: '   ABCDEFGHIJKLMNOPQRSTUVWXYZ123456   ',
      avatar: 'invalid-token' as never,
      color: '   ',
    });

    expect(saved).toEqual({
      id: 'guest-1',
      name: 'ABCDEFGHIJKLMNOPQRSTUVWX',
      avatar: 'tophat',
      color: PLAYER_COLORS[0],
    });
    expect(loadGuestProfile()).toEqual(saved);

    const blankName = saveGuestProfile({
      id: 'guest-1',
      name: '   ',
      avatar: 'crown',
      color: PLAYER_COLORS[2],
    });
    expect(blankName.name).toBe('Player');
    expect(blankName.avatar).toBe('crown');
    expect(blankName.color).toBe(PLAYER_COLORS[2]);
  });
});

describe('deriveEventFeedback', () => {
  it('derives card overlay, doubles/monopoly banners, and bot chatter cleanly', () => {
    const state = makeTestState();

    const cardFeedback = deriveEventFeedback(
      [
        {
          type: 'CARD_DRAWN',
          playerId: 'p2',
          deck: 'chance',
          cardId: 'c1',
          text: { vi: 'Nhận $50', en: 'Collect $50' },
        },
        { type: 'DICE_ROLLED', playerId: 'p1', dice: [4, 4], isDoubles: true },
      ],
      state,
      'en',
      null,
      'p1',
    );
    expect(cardFeedback.nextCard).toEqual({
      deck: 'chance',
      text: { vi: 'Nhận $50', en: 'Collect $50' },
      playerName: 'Bot',
      isBot: true,
    });
    expect(cardFeedback.banner?.kind).toBe('doubles');

    const monopolyFeedback = deriveEventFeedback(
      [
        { type: 'MONOPOLY_COMPLETED', playerId: 'p1', group: 'brown', tileIndices: [1, 3] },
        { type: 'PROPERTY_BOUGHT', playerId: 'p2', tileIndex: 6, price: 100 },
        { type: 'BOT_CHAT', playerId: 'p2', mood: 'buy' },
      ],
      state,
      'vi',
      cardFeedback.nextCard,
      'p1',
    );
    expect(monopolyFeedback.banner?.kind).toBe('monopoly');
    expect(monopolyFeedback.chatter).toEqual({ playerId: 'p2', mood: 'buy' });

    const turnEndFeedback = deriveEventFeedback(
      [{ type: 'TURN_ENDED', nextPlayerId: 'p2', turnNumber: 2 }],
      state,
      'en',
      monopolyFeedback.nextCard,
      'p1',
    );
    expect(turnEndFeedback.nextCard).toBeNull();
  });
});

function buildGenericSnapshot(
  gameConfig: unknown,
  seatOverrides: Partial<GenericRoomSnapshot['seats'][number]> = {},
): GenericRoomSnapshot {
  const baseSeat: GenericRoomSnapshot['seats'][number] = {
    seatIndex: 0,
    playerId: 'p1',
    name: 'Host',
    avatar: 'car',
    color: '#ef4444',
    isBot: false,
    connected: true,
    isHost: true,
    afkConsecutiveTurns: 0,
    botTakeover: false,
    ...seatOverrides,
  };
  return {
    roomCode: 'ABCD23',
    gameId: 'monopoly',
    status: 'lobby',
    turnTimerSeconds: 45,
    gameConfig,
    seats: [baseSeat],
    spectatorCount: 0,
    gameState: null,
    turnDeadlineMs: null,
    timerExtendedThisTurn: false,
    version: 1,
  };
}

describe('toMonopolyRoomSnapshot', () => {
  it('maps valid gameConfig and avatar values into a Monopoly RoomSnapshot', () => {
    const customRules = { ...DEFAULT_HOUSE_RULES, freeParkingJackpot: true, fastMode: true };
    const adapted = toMonopolyRoomSnapshot(
      buildGenericSnapshot({ mapId: 'international', houseRules: customRules }),
    );

    expect(adapted.mapId).toBe('international');
    expect(adapted.houseRules).toEqual(customRules);
    expect(adapted.seats[0]?.token).toBe('car');
  });

  it('falls back to default config and tophat token for invalid config or avatar', () => {
    const adapted = toMonopolyRoomSnapshot(
      buildGenericSnapshot(
        { mapId: 'invalid-map' },
        {
          name: 'Guest',
          avatar: 'unknown-piece',
          color: '#10b981',
          isHost: false,
          afkConsecutiveTurns: 1,
          botTakeover: true,
        },
      ),
    );

    expect(adapted.mapId).toBe('vietnam');
    expect(adapted.houseRules).toEqual(DEFAULT_HOUSE_RULES);
    expect(adapted.seats[0]?.token).toBe('tophat');
    expect(adapted.seats[0]?.afkConsecutiveTurns).toBe(1);
    expect(adapted.seats[0]?.botTakeover).toBe(true);
  });
});
