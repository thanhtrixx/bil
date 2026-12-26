import { ROOM_CODE_ALPHABET, RoomCodeSchema } from '@bil/engine';
import { describe, expect, it } from 'vitest';
import { addBotSeat, createInitialRoom, joinRoom, rematchRoom } from '../_internal/lobbyLogic';
import {
  allowEmote,
  applyAutomatedCommand,
  dispatchPlayerCommand,
  extendTurnTimer,
  resumeControl,
  startGame,
} from '../_internal/matchLogic';
import { generateRoomCode, toRedactedSnapshot } from '../_internal/roomTypes';
import { chooseTimeoutCommand } from '../_internal/timeoutAction';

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

  it('supports room creation, joining, and seatToken reconnection', () => {
    const { room, hostPlayerId, hostSeatToken } = createInitialRoom(
      'ABC234',
      { hostName: 'Alice', turnTimerSeconds: 30 },
      1_000,
    );
    expect(room.seats).toHaveLength(1);
    expect(room.seats[0]?.isHost).toBe(true);

    const joined = joinRoom(room, { name: 'Bob' }, 2_000);
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.room.seats).toHaveLength(2);
    expect(joined.isHost).toBe(false);

    const reconnected = joinRoom(joined.room, { name: 'Alice', seatToken: hostSeatToken }, 3_000);
    expect(reconnected.ok).toBe(true);
    if (!reconnected.ok) return;
    expect(reconnected.playerId).toBe(hostPlayerId);
    expect(reconnected.isHost).toBe(true);
    expect(reconnected.room.seats[0]?.connected).toBe(true);

    const badReconnect = joinRoom(joined.room, { name: 'Eve', seatToken: 'wrong-token' }, 3_500);
    expect(badReconnect.ok).toBe(false);
  });

  it('redacts RNG seed, rngState, and undealt card decks from snapshots', () => {
    const { room: r0, hostPlayerId } = createInitialRoom('ABC234', { hostName: 'Alice' }, 1_000);
    const r1 = addBotSeat(r0, hostPlayerId, 'balanced', 1_100);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const started = startGame(r1.room, hostPlayerId, 2_000);
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    const snapshot = toRedactedSnapshot(started.room);
    expect(snapshot.gameState).not.toBeNull();
    expect(snapshot.gameState?.seed).toBe(0);
    expect(snapshot.gameState?.rngState).toBe(0);
    expect(snapshot.gameState?.chanceDeck).toEqual([]);
    expect(snapshot.gameState?.chestDeck).toEqual([]);
    // Internal state still preserves real seed/decks
    expect(started.room.gameState?.chanceDeck.length).toBeGreaterThan(0);
  });

  it('rejects player impersonation in dispatchPlayerCommand', () => {
    const { room: r0, hostPlayerId } = createInitialRoom('ABC234', { hostName: 'Alice' }, 1_000);
    const r1 = joinRoom(r0, { name: 'Bob' }, 1_100);
    if (!r1.ok) throw new Error('join failed');
    const started = startGame(r1.room, hostPlayerId, 2_000);
    if (!started.ok) throw new Error('start failed');

    const impersonated = dispatchPlayerCommand(
      started.room,
      r1.playerId,
      { type: 'ROLL_DICE', playerId: hostPlayerId },
      2_100,
    );
    expect(impersonated.ok).toBe(false);
    if (!impersonated.ok) {
      expect(impersonated.code).toBe('FORBIDDEN');
    }
  });

  it('triggers AFK botTakeover after 2 consecutive timeouts and allows RESUME_CONTROL', () => {
    const { room: r0, hostPlayerId } = createInitialRoom('ABC234', { hostName: 'Alice' }, 1_000);
    const r1 = joinRoom(r0, { name: 'Bob' }, 1_100);
    if (!r1.ok) throw new Error('join failed');
    const started = startGame(r1.room, hostPlayerId, 2_000);
    if (!started.ok) throw new Error('start failed');

    const t1 = applyAutomatedCommand(
      started.room,
      hostPlayerId,
      { type: 'ROLL_DICE', playerId: hostPlayerId },
      true,
      50_000,
    );
    expect(t1.ok).toBe(true);
    if (!t1.ok) return;
    expect(t1.takeoverTriggered).toBe(false);
    expect(t1.room.seats[0]?.afkConsecutiveTurns).toBe(1);
    expect(t1.room.seats[0]?.botTakeover).toBe(false);

    const t2Cmd = chooseTimeoutCommand(t1.room.gameState!, hostPlayerId)!;
    const t2 = applyAutomatedCommand(t1.room, hostPlayerId, t2Cmd, true, 90_000);
    expect(t2.ok).toBe(true);
    if (!t2.ok) return;
    expect(t2.takeoverTriggered).toBe(true);
    expect(t2.room.seats[0]?.afkConsecutiveTurns).toBe(2);
    expect(t2.room.seats[0]?.botTakeover).toBe(true);

    // Commands rejected while under botTakeover
    const blocked = dispatchPlayerCommand(
      t2.room,
      hostPlayerId,
      { type: 'ROLL_DICE', playerId: hostPlayerId },
      91_000,
    );
    expect(blocked.ok).toBe(false);

    const resumed = resumeControl(t2.room, hostPlayerId, 92_000);
    expect(resumed.ok).toBe(true);
    if (!resumed.ok) return;
    expect(resumed.room.seats[0]?.botTakeover).toBe(false);
    expect(resumed.room.seats[0]?.afkConsecutiveTurns).toBe(0);
  });

  it('allows EXTEND_TURN_TIMER once per turn', () => {
    const { room: r0, hostPlayerId } = createInitialRoom('ABC234', { hostName: 'Alice' }, 1_000);
    const r1 = joinRoom(r0, { name: 'Bob' }, 1_100);
    if (!r1.ok) throw new Error('join failed');
    const started = startGame(r1.room, hostPlayerId, 2_000);
    if (!started.ok) throw new Error('start failed');

    const ext1 = extendTurnTimer(started.room, hostPlayerId, 3_000);
    expect(ext1.ok).toBe(true);
    if (!ext1.ok) return;
    expect(ext1.room.timerExtendedThisTurn).toBe(true);
    expect(ext1.room.turnDeadlineMs).toBe((started.room.turnDeadlineMs ?? 0) + 15_000);

    const ext2 = extendTurnTimer(ext1.room, hostPlayerId, 4_000);
    expect(ext2.ok).toBe(false);
  });

  it('supports REMATCH after GAME_OVER', () => {
    const { room: r0, hostPlayerId } = createInitialRoom('ABC234', { hostName: 'Alice' }, 1_000);
    const r1 = joinRoom(r0, { name: 'Bob' }, 1_100);
    if (!r1.ok) throw new Error('join failed');
    const started = startGame(r1.room, hostPlayerId, 2_000);
    if (!started.ok) throw new Error('start failed');

    const conceded = dispatchPlayerCommand(
      started.room,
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
