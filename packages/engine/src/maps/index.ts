import type { BoardConfig, MapId } from '../types';
import { INTERNATIONAL_BOARD } from './international';
import { VIETNAM_BOARD } from './vietnam';

/** Registry of all playable Monopoly board configurations keyed by MapId. */
export const MAPS: Record<MapId, BoardConfig> = {
  vietnam: VIETNAM_BOARD,
  international: INTERNATIONAL_BOARD,
};

/** Return the immutable BoardConfig (tiles, currencySymbol, cards, rules) for a MapId. */
export function getBoardConfig(mapId: MapId): BoardConfig {
  return MAPS[mapId];
}
