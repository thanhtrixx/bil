import { ROOM_CODE_ALPHABET, RoomCodeSchema } from '@bil/game-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_REGISTRY } from '../_internal/gameRegistry';
import {
  addBotSeat,
  createInitialRoom,
  joinRoom,
  rematchRoom,
  removeSeat,
  setSeatConnected,
  switchRoomGame,
  updateRoomConfig,
  updateSeat,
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

function expectOk<T extends { ok: true }>(
  res: T | { ok: false; code: string; message: string },
): T {
  if (!res.ok) throw new Error(`Expected ok, got ${res.code}: ${res.message}`);
  return res;
}

function expectErrCode(res: { ok: true } | { ok: false; code: string }, code: string): void {
  expect(res.ok).toBe(false);
  if (!res.ok) expect(res.code).toBe(code);
}

function createMonopolyLobby() {
  return expectOk(
    createInitialRoom('ABC234', { gameId: 'monopoly', hostName: 'Alice' }, monopolyDef, 1_000),
  );
}

function createStartedMonopolyRoom() {
  const created = createMonopolyLobby();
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

  it('initializes human and bot seats with clean AFK defaults and collision avoidance', () => {
    const created = createMonopolyLobby();
    const host = created.room.seats[0]!;
    expect(host).toMatchObject({ afkConsecutiveTurns: 0, botTakeover: false });
    expect('personality' in host).toBe(false);

    const joined = joinRoom(
      created.room,
      monopolyDef,
      { name: '  Bob  ', avatar: host.avatar, color: host.color },
      1_100,
    );
    if (!joined.ok) throw new Error('join failed');
    const guest = joined.room.seats[1]!;
    expect(guest).toMatchObject({ name: 'Bob', afkConsecutiveTurns: 0, botTakeover: false });
    expect('personality' in guest).toBe(false);
    expect(guest.avatar).not.toBe(host.avatar);
    expect(guest.color).not.toBe(host.color);

    const b1 = addBotSeat(joined.room, monopolyDef, created.hostPlayerId, 'balanced', 1_200);
    if (!b1.ok) throw new Error('bot1 failed');
    const b2 = addBotSeat(b1.room, monopolyDef, created.hostPlayerId, undefined, 1_300);
    if (!b2.ok) throw new Error('bot2 failed');
    const bots = b2.room.seats.slice(2);
    expect(bots[0]).toMatchObject({
      isBot: true,
      personality: 'balanced',
      afkConsecutiveTurns: 0,
      botTakeover: false,
    });
    expect(bots[1]?.personality).toBeTruthy();
    expect(new Set(b2.room.seats.map((s) => s.avatar)).size).toBe(4);
    expect(new Set(b2.room.seats.map((s) => s.color)).size).toBe(4);
  });

  it('enforces capacity and phase guards on joinRoom and addBotSeat', () => {
    const started = createStartedMonopolyRoom();
    expectErrCode(joinRoom(started.room, monopolyDef, { name: 'Eve' }, 2_500), 'ROOM_STARTED');

    const noBotsDef = {
      ...secretDuelDefinition,
      capabilities: { ...secretDuelDefinition.capabilities, supportsBots: false },
    };
    const duel = expectOk(createInitialRoom('DUE234', { gameId: 'secret-duel' }, noBotsDef, 1_000));
    expectErrCode(
      addBotSeat(duel.room, noBotsDef, duel.hostPlayerId, undefined, 1_100),
      'BOTS_DISABLED',
    );

    const full = expectOk(joinRoom(duel.room, secretDuelDefinition, { name: 'Bob' }, 1_200));
    expectErrCode(joinRoom(full.room, secretDuelDefinition, { name: 'Cara' }, 1_300), 'ROOM_FULL');
    expectErrCode(
      addBotSeat(full.room, secretDuelDefinition, duel.hostPlayerId, undefined, 1_400),
      'ROOM_FULL',
    );
  });

  it('updates seats with trimming, whitespace fallback, and phase/existence guards', () => {
    const created = createMonopolyLobby();
    const renamed = updateSeat(
      created.room,
      created.hostPlayerId,
      { name: '  Alicia  ', avatar: 'car', color: '#112233', teamId: 'red' },
      1_100,
    );
    if (!renamed.ok) throw new Error('update failed');
    expect(renamed.room.seats[0]).toMatchObject({
      name: 'Alicia',
      avatar: 'car',
      color: '#112233',
      teamId: 'red',
    });

    const blank = updateSeat(renamed.room, created.hostPlayerId, { name: '   ' }, 1_200);
    if (!blank.ok) throw new Error('blank update failed');
    expect(blank.room.seats[0]?.name).toBe('Alicia');

    const missing = updateSeat(blank.room, 'missing-id', { name: 'Ghost' }, 1_300);
    expect(missing.ok ? '' : missing.code).toBe('SEAT_NOT_FOUND');

    const started = createStartedMonopolyRoom();
    const inGame = updateSeat(started.room, started.hostPlayerId, { name: 'Nope' }, 2_500);
    expect(inGame.ok ? '' : inGame.code).toBe('INVALID_PHASE');
  });

  it('removes non-host seats, re-indexes seatIndex, and deletes seatToken', () => {
    const created = createMonopolyLobby();
    const bob = joinRoom(created.room, monopolyDef, { name: 'Bob' }, 1_100);
    if (!bob.ok) throw new Error('bob join failed');
    const cara = joinRoom(bob.room, monopolyDef, { name: 'Cara' }, 1_200);
    if (!cara.ok) throw new Error('cara join failed');

    const selfErr = removeSeat(cara.room, created.hostPlayerId, created.hostPlayerId, 1_300);
    expect(selfErr.ok ? '' : selfErr.code).toBe('INVALID_TARGET');
    const missingErr = removeSeat(cara.room, created.hostPlayerId, 'nope', 1_400);
    expect(missingErr.ok ? '' : missingErr.code).toBe('SEAT_NOT_FOUND');

    const removed = removeSeat(cara.room, created.hostPlayerId, bob.playerId, 1_500);
    if (!removed.ok) throw new Error('remove failed');
    expect(removed.room.seats.map((s) => [s.name, s.seatIndex])).toEqual([
      ['Alice', 0],
      ['Cara', 1],
    ]);
    expect(bob.playerId in removed.room.seatTokens).toBe(false);
    expect(removed.room.seatTokens[cara.playerId]).toBe(cara.seatToken);
  });

  it('updates seat connection flag, version, and lastActivityMs', () => {
    const created = createMonopolyLobby();
    const next = setSeatConnected(created.room, created.hostPlayerId, true, 5_000);
    expect(next.seats[0]?.connected).toBe(true);
    expect(next.version).toBe(created.room.version + 1);
    expect(next.lastActivityMs).toBe(5_000);
  });

  it('resets AFK/timer/gameState on rematch and game switch and guards TOO_MANY_PLAYERS', () => {
    const lobby = createMonopolyLobby();
    const s2 = expectOk(joinRoom(lobby.room, monopolyDef, { name: 'Bob' }, 1_100));
    const s3 = expectOk(joinRoom(s2.room, monopolyDef, { name: 'Cara' }, 1_200));
    expectErrCode(
      switchRoomGame(s3.room, secretDuelDefinition, lobby.hostPlayerId, undefined, 2_000),
      'TOO_MANY_PLAYERS',
    );

    const dirtyFinished = {
      ...s2.room,
      status: 'finished' as const,
      gameState: { fake: true },
      turnDeadlineMs: 9_999,
      timerExtendedThisTurn: true,
      seats: s2.room.seats.map((s, i) =>
        i === 0 ? { ...s, afkConsecutiveTurns: 2, botTakeover: true } : s,
      ),
    };
    const resets = [
      expectOk(rematchRoom(dirtyFinished, lobby.hostPlayerId, 3_000)),
      expectOk(
        switchRoomGame(dirtyFinished, secretDuelDefinition, lobby.hostPlayerId, undefined, 3_000),
      ),
    ];
    for (const res of resets) {
      expect(res.room).toMatchObject({
        status: 'lobby',
        gameState: null,
        turnDeadlineMs: null,
        timerExtendedThisTurn: false,
      });
      expect(res.room.seats.every((s) => s.afkConsecutiveTurns === 0 && !s.botTakeover)).toBe(true);
    }
  });
});
