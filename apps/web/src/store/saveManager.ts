import { type DomainEvent, type GameState, GameStateSchema } from '@bil/engine';
import { readStoredJson, writeStoredJson } from '@bil/shared';
import type { SaveSlotId, SaveSlotMeta } from '@bil/ui';

const SAVES_KEY = 'bil:saves:v1';
const LEGACY_AUTOSAVE_KEY = 'bil:autosave:v1';

interface StoredSaveRecord {
  meta: SaveSlotMeta;
  state: GameState;
  events?: DomainEvent[];
}

type SavesStoreMap = Partial<Record<SaveSlotId, StoredSaveRecord>>;

function readSavesMap(): SavesStoreMap {
  const raw = readStoredJson<SavesStoreMap>(SAVES_KEY);
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw;
  }
  // Migrate legacy autosave if present
  const legacy = readStoredJson<unknown>(LEGACY_AUTOSAVE_KEY);
  if (legacy) {
    const parsed = GameStateSchema.safeParse(legacy);
    if (parsed.success) {
      const record = buildRecord('autosave', parsed.data, 'Auto-Save');
      const map: SavesStoreMap = { autosave: record };
      writeSavesMap(map);
      return map;
    }
  }
  return {};
}

function writeSavesMap(map: SavesStoreMap): void {
  writeStoredJson(SAVES_KEY, map);
}

function buildRecord(
  slotId: SaveSlotId,
  state: GameState,
  customName?: string,
  events?: readonly DomainEvent[],
): StoredSaveRecord {
  return {
    meta: {
      id: slotId,
      name:
        customName ?? (slotId === 'autosave' ? 'Auto-Save' : `Slot ${slotId.replace('slot-', '')}`),
      savedAt: Date.now(),
      mapId: state.mapId,
      turnNumber: state.turnNumber,
      players: state.players.map((p) => ({
        name: p.name,
        cash: p.cash,
        color: p.color,
        bankrupt: p.bankrupt,
      })),
    },
    state,
    ...(events !== undefined ? { events: events.slice(-300) } : {}),
  };
}

/** Return metadata for all local save slots (autosave and slot-1..4) without loading full states. */
export function listSaveSlots(): Partial<Record<SaveSlotId, SaveSlotMeta | null>> {
  const map = readSavesMap();
  return {
    autosave: map.autosave?.meta ?? null,
    'slot-1': map['slot-1']?.meta ?? null,
    'slot-2': map['slot-2']?.meta ?? null,
    'slot-3': map['slot-3']?.meta ?? null,
    'slot-4': map['slot-4']?.meta ?? null,
  };
}

/** Persist GameState and optional recent events to a localStorage save slot and return updated metadata. */
export function saveToSlot(
  slotId: SaveSlotId,
  state: GameState,
  customName?: string,
  events?: readonly DomainEvent[],
): Partial<Record<SaveSlotId, SaveSlotMeta | null>> {
  const map = readSavesMap();
  map[slotId] = buildRecord(slotId, state, customName, events);
  writeSavesMap(map);
  return listSaveSlots();
}

/** Load and Zod-validate a saved GameState and up to 300 recent events from localStorage, or null if invalid. */
export function loadSlotWithEvents(
  slotId: SaveSlotId,
): { state: GameState; events: DomainEvent[] } | null {
  const map = readSavesMap();
  const record = map[slotId];
  if (!record) return null;
  const parsed = GameStateSchema.safeParse(record.state);
  if (!parsed.success) return null;
  const events = Array.isArray(record.events) ? record.events.slice(-300) : [];
  return { state: parsed.data, events };
}

function loadFromSlot(slotId: SaveSlotId): GameState | null {
  return loadSlotWithEvents(slotId)?.state ?? null;
}

/** Remove a local save slot from localStorage and return updated slot metadata. */
export function deleteSlot(slotId: SaveSlotId): Partial<Record<SaveSlotId, SaveSlotMeta | null>> {
  const map = readSavesMap();
  delete map[slotId];
  writeSavesMap(map);
  return listSaveSlots();
}

/** Serialize a saved slot's GameState as pretty-printed JSON, or null if missing/invalid. */
export function exportSlotJson(slotId: SaveSlotId): string | null {
  const state = loadFromSlot(slotId);
  if (!state) return null;
  return JSON.stringify(state, null, 2);
}

/** Parse and Zod-validate a raw JSON save string into a GameState, returning a discriminated result. */
export function importSaveJson(
  rawText: string,
): { ok: true; state: GameState } | { ok: false; error: string } {
  try {
    const raw = JSON.parse(rawText);
    const parsed = GameStateSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid save format' };
    }
    return { ok: true, state: parsed.data };
  } catch {
    return { ok: false, error: 'Invalid JSON' };
  }
}
