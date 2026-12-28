import type { RoomStatus } from '@bil/game-core';
import type { BotPersonality, MapId, TokenKind } from '@bil/shared';
import type { GameState, HouseRulesConfig } from './types';

/** Runtime seat metadata in an online multiplayer room. */
export interface RoomSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  token: TokenKind;
  color: string;
  isBot: boolean;
  personality?: BotPersonality;
  connected: boolean;
  isHost: boolean;
  afkConsecutiveTurns: number;
  botTakeover: boolean;
}

/** Authoritative online room snapshot adapted for Monopoly UI views. */
export interface RoomSnapshot {
  roomCode: string;
  status: RoomStatus;
  mapId: MapId;
  houseRules: HouseRulesConfig;
  turnTimerSeconds: number;
  seats: RoomSeat[];
  gameState: GameState | null;
  turnDeadlineMs: number | null;
  timerExtendedThisTurn: boolean;
  version: number;
}

/** Strip RNG seed, internal PRNG state, and undealt card decks before sending GameState to clients. */
export function redactStateForClient(state: GameState): GameState {
  return {
    ...state,
    seed: 0,
    rngState: 0,
    chanceDeck: [],
    chestDeck: [],
  };
}
