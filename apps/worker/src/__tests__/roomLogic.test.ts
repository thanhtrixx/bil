import { ROOM_CODE_ALPHABET, RoomCodeSchema } from '@bil/game-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_REGISTRY } from '../_internal/gameRegistry';
import {
  addBotSeat,
  createInitialRoom,
  joinRoom,
  rematchRoom,
  switchRoomGame,
  updateRoomConfig,
} from '../_internal/lobbyLogic';
import {
  allowEmote,
  applyAutomatedCommand,
  dispatchPlayerCommand,
  extendTurnTimer,
  resumeControl,
  startGame,
} from '../_internal/matchLogic';
import {
  generateRoomCode,
  resolveValidatedConfig,
  toProjectedSnapshot,
} from '../_internal/roomTypes';
import { secretDuelDefinition } from './mockDuelGame';

const monopolyDef = DEFAULT_GAME_REGISTRY.require('monopoly');

function createStartedMonopolyRoom() {
  const created = createInitialRoom(
    'ABC234',
    { gameId: 'monopoly', hostName: 'Alice' },
    monopolyDef,
    1_000,
  );
  if (!created.ok) throw new Error('create failed');
  const joined = joinRoom(created.room, monopolyDef, { name: 'Bob' }, 1_100);
  if (!joined.ok) throw new Error('join failed');
  const started = startGame(joined.room, monopolyDef, created.hostPlayerId, 2_000);
  if (!started.ok) throw new Error('start failed');
  return {
    room: started.room,
    hostPlayerId: created.hostPlayerId,
    guestPlayerId: joined.playerId,
  };
}

describe('roomLogic', () => {
  it('generates valid 6-character room codes from ROOM_CODE_ALPHABET', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateRoomCode();
      expect(RoomCodeSchema.safeParse(code).success).toBe(true);
      for (const ch of code) {
        expect(ROOM_CODE_ALPHABET.includes(ch)).toBe(true);
      }
    }
  });

  it('supports room creation, joining, seatToken reconnection, and nested config merging', () => {
    const created = createInitialRoom(
      'ABC234',
      { gameId: 'monopoly', hostName: 'Alice', turnTimerSeconds: 30 },
      monopolyDef,
      1_000,
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.seats).toHaveLength(1);
    expect(created.room.seats[0]?.isHost).toBe(true);

    const patched = updateRoomConfig(
      created.room,
      monopolyDef,
      created.hostPlayerId,
      { gameConfig: { houseRules: { fastMode: true } } },
      1_500,
    );
    expect(patched.ok).toBe(true);
    if (!patched.ok) return;
    const cfg = patched.room.gameConfig as { mapId: string; houseRules: { fastMode: boolean } };
    expect(cfg.mapId).toBe('vietnam');
    expect(cfg.houseRules.fastMode).toBe(true);

    const badCfg = resolveValidatedConfig(monopolyDef, { mapId: 'invalid-map' });
    expect(badCfg.ok).toBe(false);

    const joined = joinRoom(patched.room, monopolyDef, { name: 'Bob' }, 2_000);
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.room.seats).toHaveLength(2);
    expect(joined.isHost).toBe(false);

    const reconnected = joinRoom(
      joined.room,
      monopolyDef,
      { name: 'Alice', seatToken: created.hostSeatToken },
      3_000,
    );
    expect(reconnected.ok).toBe(true);
    if (!reconnected.ok) return;
    expect(reconnected.playerId).toBe(created.hostPlayerId);
    expect(reconnected.isHost).toBe(true);
    expect(reconnected.room.seats[0]?.connected).toBe(true);

    const badReconnect = joinRoom(
      joined.room,
      monopolyDef,
      { name: 'Eve', seatToken: 'wrong-token' },
      3_500,
    );
    expect(badReconnect.ok).toBe(false);
  });

  it('projects Monopoly snapshots safely without RNG seed or undealt decks', () => {
    const created = createInitialRoom(
      'ABC234',
      { gameId: 'monopoly', hostName: 'Alice' },
      monopolyDef,
      1_000,
    );
    if (!created.ok) throw new Error('create failed');
    const r1 = addBotSeat(created.room, monopolyDef, created.hostPlayerId, 'balanced', 1_100);
    if (!r1.ok) throw new Error('addBot failed');
    const started = startGame(r1.room, monopolyDef, created.hostPlayerId, 2_000);
    if (!started.ok) throw new Error('start failed');

    const snapshot = toProjectedSnapshot(started.room, monopolyDef, 'spectator', 0);
    const view = snapshot.gameState as {
      seed: number;
      rngState: number;
      chanceDeck: unknown[];
      chestDeck: unknown[];
    };
    expect(view.seed).toBe(0);
    expect(view.rngState).toBe(0);
    expect(view.chanceDeck).toEqual([]);
    expect(view.chestDeck).toEqual([]);
    const internal = started.room.gameState as { chanceDeck: unknown[] };
    expect(internal.chanceDeck.length).toBeGreaterThan(0);
  });

  it('rejects player impersonation in dispatchPlayerCommand', () => {
    const { room, hostPlayerId, guestPlayerId } = createStartedMonopolyRoom();
    const impersonated = dispatchPlayerCommand(
      room,
      monopolyDef,
      guestPlayerId,
      { type: 'ROLL_DICE', playerId: hostPlayerId },
      2_100,
    );
    expect(impersonated.ok).toBe(false);
    if (!impersonated.ok) expect(impersonated.code).toBe('FORBIDDEN');
  });

  it('triggers AFK botTakeover after 2 consecutive timeouts and allows RESUME_CONTROL', () => {
    const { room, hostPlayerId } = createStartedMonopolyRoom();
    const t1 = applyAutomatedCommand(
      room,
      monopolyDef,
      hostPlayerId,
      { type: 'ROLL_DICE', playerId: hostPlayerId },
      true,
      50_000,
    );
    expect(t1.ok).toBe(true);
    if (!t1.ok) return;
    expect(t1.takeoverTriggered).toBe(false);
    expect(t1.room.seats[0]?.afkConsecutiveTurns).toBe(1);

    const t2Cmd = monopolyDef.chooseTimeoutCommand!(t1.room.gameState, hostPlayerId)!;
    const t2 = applyAutomatedCommand(t1.room, monopolyDef, hostPlayerId, t2Cmd, true, 90_000);
    expect(t2.ok).toBe(true);
    if (!t2.ok) return;
    expect(t2.takeoverTriggered).toBe(true);
    expect(t2.room.seats[0]?.botTakeover).toBe(true);

    const blocked = dispatchPlayerCommand(
      t2.room,
      monopolyDef,
      hostPlayerId,
      { type: 'ROLL_DICE', playerId: hostPlayerId },
      91_000,
    );
    expect(blocked.ok).toBe(false);

    const resumed = resumeControl(t2.room, monopolyDef, hostPlayerId, 92_000);
    expect(resumed.ok).toBe(true);
    if (!resumed.ok) return;
    expect(resumed.room.seats[0]?.botTakeover).toBe(false);
    expect(resumed.room.seats[0]?.afkConsecutiveTurns).toBe(0);
  });

  it('allows EXTEND_TURN_TIMER once per turn and REMATCH after GAME_OVER', () => {
    const { room, hostPlayerId } = createStartedMonopolyRoom();
    const ext1 = extendTurnTimer(room, monopolyDef, hostPlayerId, 3_000);
    expect(ext1.ok).toBe(true);
    if (!ext1.ok) return;
    expect(ext1.room.timerExtendedThisTurn).toBe(true);
    expect(ext1.room.turnDeadlineMs).toBe((room.turnDeadlineMs ?? 0) + 15_000);

    const ext2 = extendTurnTimer(ext1.room, monopolyDef, hostPlayerId, 4_000);
    expect(ext2.ok).toBe(false);

    const conceded = dispatchPlayerCommand(
      room,
      monopolyDef,
      hostPlayerId,
      { type: 'CONCEDE', playerId: hostPlayerId },
      5_000,
    );
    expect(conceded.ok).toBe(true);
    if (!conceded.ok) return;
    expect(conceded.room.status).toBe('finished');

    const rematched = rematchRoom(conceded.room, hostPlayerId, 6_000);
    expect(rematched.ok).toBe(true);
    if (!rematched.ok) return;
    expect(rematched.room.status).toBe('lobby');
    expect(rematched.room.gameState).toBeNull();
  });

  it('enforces switchRoomGame role, phase, and maxPlayers checks', () => {
    const { room, hostPlayerId, guestPlayerId } = createStartedMonopolyRoom();
    expect(switchRoomGame(room, secretDuelDefinition, hostPlayerId, undefined, 3_000).ok).toBe(
      false,
    );
    const conceded = dispatchPlayerCommand(
      room,
      monopolyDef,
      hostPlayerId,
      { type: 'CONCEDE', playerId: hostPlayerId },
      4_000,
    );
    if (!conceded.ok) throw new Error('concede failed');
    expect(
      switchRoomGame(conceded.room, secretDuelDefinition, guestPlayerId, undefined, 4_500).ok,
    ).toBe(false);
    const switched = switchRoomGame(
      conceded.room,
      secretDuelDefinition,
      hostPlayerId,
      { targetMoves: 4 },
      5_000,
    );
    expect(switched.ok).toBe(true);
    if (!switched.ok) return;
    expect(switched.room.gameId).toBe('secret-duel');
    expect(switched.room.status).toBe('lobby');
    expect(switched.room.gameState).toBeNull();
  });

  it('rate-limits emotes in memory', () => {
    const history = new Map<string, number[]>();
    expect(allowEmote(history, 'p1', 1000)).toBe(true);
    expect(allowEmote(history, 'p1', 1100)).toBe(true);
    expect(allowEmote(history, 'p1', 1200)).toBe(true);
    expect(allowEmote(history, 'p1', 1300)).toBe(true);
    expect(allowEmote(history, 'p1', 1400)).toBe(false);
    expect(allowEmote(history, 'p1', 7000)).toBe(true);
  });
});
