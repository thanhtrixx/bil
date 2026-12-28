import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  GameIdSchema,
  GenericClientWsMessageSchema,
  GenericCreateRoomBodySchema,
  GenericRoomPreviewSchema,
  GenericRoomSnapshotSchema,
  GenericServerWsMessageSchema,
  ROOM_CODE_ALPHABET,
  RoomCodeSchema,
} from '../protocol';
import { createGameRegistry } from '../registry';
import type { AnyGameDefinition } from '../types';

function makeStubGame(id: string): AnyGameDefinition {
  return {
    id,
    version: 1,
    genre: 'card',
    capabilities: {
      minPlayers: 2,
      maxPlayers: 4,
      turnMode: 'sequential',
      hasHiddenInfo: false,
      supportsBots: true,
      supportsSpectators: true,
    },
    configSchema: z.object({}),
    commandSchema: z.object({ type: z.literal('PASS'), playerId: z.string() }),
    defaultConfig: {},
    createInitialState: () => ({ state: {}, events: [] }),
    applyCommand: (state) => ({ ok: true, state, events: [] }),
    getActingPlayerIds: () => [],
    getLegalCommandTypes: () => [],
    isGameOver: () => null,
    projectStateForPlayer: (s) => s,
  };
}

describe('@bil/game-core registry', () => {
  it('registers, lists, and resolves game definitions by id', () => {
    const reg = createGameRegistry([makeStubGame('monopoly'), makeStubGame('uno')]);
    expect(reg.has('monopoly')).toBe(true);
    expect(reg.has('chess')).toBe(false);
    expect(reg.ids()).toEqual(['monopoly', 'uno']);
    expect(reg.list()).toHaveLength(2);
    expect(reg.require('uno').id).toBe('uno');

    reg.register(makeStubGame('bau-cua'));
    expect(reg.get('bau-cua')?.id).toBe('bau-cua');
  });

  it('rejects duplicate, invalid, or unknown game ids', () => {
    const reg = createGameRegistry([makeStubGame('uno')]);
    expect(() => reg.register(makeStubGame('uno'))).toThrow(/Duplicate/);
    expect(() => reg.register(makeStubGame('Bad_ID'))).toThrow(/Invalid gameId/);
    expect(() => reg.require('missing')).toThrow(/Unknown gameId/);
  });
});

describe('@bil/game-core protocol schemas', () => {
  it('validates room codes and kebab-case game IDs', () => {
    expect(ROOM_CODE_ALPHABET).toHaveLength(32);
    expect(RoomCodeSchema.safeParse('ABC234').success).toBe(true);
    expect(RoomCodeSchema.safeParse('ABC01I').success).toBe(false);
    expect(GameIdSchema.safeParse('tien-len').success).toBe(true);
    expect(GameIdSchema.safeParse('TienLen').success).toBe(false);
  });

  it('validates generic create-room, preview, snapshot, and WS messages', () => {
    const createParsed = GenericCreateRoomBodySchema.parse({});
    expect(createParsed.gameId).toBe('monopoly');

    const preview = GenericRoomPreviewSchema.parse({
      roomCode: 'ABCDEF',
      gameId: 'uno',
      status: 'lobby',
      seatCount: 2,
      maxSeats: 8,
      playerNames: ['An', 'Binh'],
    });
    expect(preview.gameId).toBe('uno');

    const snapshot = GenericRoomSnapshotSchema.parse({
      roomCode: 'ABCDEF',
      gameId: 'uno',
      status: 'lobby',
      turnTimerSeconds: 30,
      gameConfig: { stackDrawTwo: true },
      seats: [
        {
          seatIndex: 0,
          playerId: 'p1',
          name: 'An',
          avatar: 'star',
          color: '#ef4444',
          isBot: false,
          connected: true,
          isHost: true,
          afkConsecutiveTurns: 0,
          botTakeover: false,
        },
      ],
      spectatorCount: 1,
      gameState: null,
      turnDeadlineMs: null,
      timerExtendedThisTurn: false,
      version: 1,
    });
    expect(snapshot.spectatorCount).toBe(1);

    expect(
      GenericClientWsMessageSchema.safeParse({ type: 'SWITCH_GAME', gameId: 'bau-cua' }).success,
    ).toBe(true);
    expect(
      GenericClientWsMessageSchema.safeParse({
        type: 'DISPATCH_COMMAND',
        command: { type: 'PLAY_CARD', playerId: 'p1', cardId: 'r-7' },
      }).success,
    ).toBe(true);
    expect(
      GenericServerWsMessageSchema.safeParse({
        type: 'WELCOME',
        playerId: null,
        seatToken: null,
        isHost: false,
        isSpectator: true,
        room: snapshot,
      }).success,
    ).toBe(true);
  });
});
