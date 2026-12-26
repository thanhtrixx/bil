import { createInitialState, type DomainEvent } from '@bil/engine';
import type { UserPreferences } from '@bil/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deriveEventFeedback } from '../_internal/eventFeedback';
import { loadUserPreferences, saveUserPreferences } from '../preferencesManager';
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
