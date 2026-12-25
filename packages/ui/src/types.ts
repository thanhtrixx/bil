import type { MapId } from '@bil/engine';

/** Identifier for the 5 localStorage save slots (autosave + 4 manual slots). */
export type SaveSlotId = 'autosave' | 'slot-1' | 'slot-2' | 'slot-3' | 'slot-4';

/** Summary metadata rendered in SaveLoadModal without deserializing full GameState. */
export interface SaveSlotMeta {
  id: SaveSlotId;
  name: string;
  savedAt: number;
  mapId: MapId;
  turnNumber: number;
  players: Array<{
    name: string;
    cash: number;
    color: string;
    bankrupt: boolean;
  }>;
}

/** Active Chance/Chest card modal payload, or null when hidden. */
export type ActiveCardOverlay = {
  deck: 'chance' | 'chest';
  text: { vi: string; en: string };
  playerName: string;
} | null;

/** Transient HUD event toast payload, or null when hidden. */
export type ActiveBanner = {
  id: number;
  kind: 'doubles' | 'monopoly' | 'jail' | 'released' | 'freeParking' | 'saved';
  text: string;
  tone: 'amber' | 'emerald' | 'rose' | 'sky';
} | null;

/** Short bot speech bubble attached to a player card, or null when hidden. */
export type BotChatterBubble = {
  playerId: string;
  text: string;
} | null;

/** Optional pre-populated fields when opening TradeModal from a quick-trade button. */
export interface TradePrefill {
  partnerId?: string;
  offerCash?: number;
  requestCash?: number;
  offerTileIndices?: number[];
  requestTileIndices?: number[];
  offerJailCards?: number;
  requestJailCards?: number;
}

/** Category filter tab for ActivityLogDrawer entries. */
export type LogCategory = 'all' | 'trade' | 'rent' | 'build' | 'auction' | 'movement' | 'other';
