import { createGameRegistry, type GameRegistry, type GenericServerWsMessage } from '@bil/game-core';
import { sortTienLenCards, type TienLenPlayerView } from '@bil/game-tien-len';
import type { XiDachPlayerView } from '@bil/game-xi-dach';
import { describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

import { DEFAULT_GAME_REGISTRY } from '../_internal/gameRegistry';
import { GameRoomDO } from '../GameRoomDO';
import worker from '../index';
import { type DuelView, secretDuelDefinition } from './mockDuelGame';

interface FakeSocket {
  attachment: unknown;
  sent: string[];
  closed: boolean;
  send: (data: string) => void;
  close: () => void;
  serializeAttachment: (att: unknown) => void;
  deserializeAttachment: () => unknown;
}

function createFakeSocket(): FakeSocket {
  const sock: FakeSocket = {
    attachment: null,
    sent: [],
    closed: false,
    send: (data) => {
      sock.sent.push(data);
    },
    close: () => {
      sock.closed = true;
    },
    serializeAttachment: (att) => {
      sock.attachment = att;
    },
    deserializeAttachment: () => sock.attachment,
  };
  return sock;
}

function createFakeStorage() {
  let row: { payload: string; updated_at: number } | null = null;
  let alarmMs: number | null = null;
  let writeCount = 0;

  const sql = {
    exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]) {
      const normalized = query.trim().toUpperCase();
      if (normalized.startsWith('INSERT INTO ROOM_STATE')) {
        writeCount += 1;
        row = { payload: String(bindings[0]), updated_at: Number(bindings[1]) };
      } else if (normalized.startsWith('DELETE FROM ROOM_STATE')) {
        row = null;
      }
      return {
        toArray: (): T[] =>
          normalized.startsWith('SELECT PAYLOAD FROM ROOM_STATE') && row
            ? ([{ payload: row.payload }] as T[])
            : [],
      };
    },
  };

  return {
    sql,
    getWriteCount: () => writeCount,
    getAlarm: () => alarmMs,
    getRow: () => row,
    setAlarm: async (ms: number) => {
      alarmMs = ms;
    },
    deleteAlarm: async () => {
      alarmMs = null;
    },
  };
}

function createDoHarness(
  storage = createFakeStorage(),
  registry: GameRegistry = DEFAULT_GAME_REGISTRY,
) {
  const sockets: FakeSocket[] = [];
  const ctx = {
    storage,
    blockConcurrencyWhile: (fn: () => Promise<void>) => fn(),
    acceptWebSocket: (ws: FakeSocket) => {
      sockets.push(ws);
    },
    getWebSockets: () => sockets.filter((s) => !s.closed),
  };
  const roomDo = new GameRoomDO(ctx as unknown as DurableObjectState, {} as Env, registry);
  return { roomDo, storage, sockets };
}

function parseSent(ws: FakeSocket): GenericServerWsMessage[] {
  return ws.sent.map((raw) => JSON.parse(raw) as GenericServerWsMessage);
}

function lastOfType<T extends GenericServerWsMessage['type']>(
  ws: FakeSocket,
  type: T,
): Extract<GenericServerWsMessage, { type: T }> | undefined {
  const msgs = parseSent(ws);
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (msgs[i]?.type === type) return msgs[i] as Extract<GenericServerWsMessage, { type: T }>;
  }
  return undefined;
}

function sendMsg(roomDo: GameRoomDO, ws: FakeSocket, payload: unknown): Promise<void> {
  return roomDo.webSocketMessage(ws as unknown as WebSocket, JSON.stringify(payload));
}

function callWorker(request: Request, env: Env): Promise<Response> | Response {
  return worker.fetch!(
    request as unknown as Request<unknown, IncomingRequestCfProperties<unknown>>,
    env,
    {} as ExecutionContext,
  );
}

function createDuelRegistry(): GameRegistry {
  return createGameRegistry([DEFAULT_GAME_REGISTRY.require('monopoly'), secretDuelDefinition]);
}

async function setupDuelMatch(targetMoves = 12) {
  const registry = createDuelRegistry();
  const storage = createFakeStorage();
  const harness = createDoHarness(storage, registry);
  const created = await harness.roomDo.createRoom('DUE234', {
    gameId: 'secret-duel',
    hostName: 'P1',
    turnTimerSeconds: 20,
    gameConfig: { targetMoves },
  });
  if (!created.ok) throw new Error('create failed');
  const p1Ws = createFakeSocket();
  const p2Ws = createFakeSocket();
  const specWs = createFakeSocket();
  harness.sockets.push(p1Ws, p2Ws, specWs);

  await sendMsg(harness.roomDo, p1Ws, {
    type: 'JOIN_ROOM',
    name: 'P1',
    seatToken: created.seatToken,
  });
  await sendMsg(harness.roomDo, p2Ws, { type: 'JOIN_ROOM', name: 'P2' });
  const p2Welcome = parseSent(p2Ws).find((m) => m.type === 'WELCOME');
  if (p2Welcome?.type !== 'WELCOME' || !p2Welcome.playerId) throw new Error('p2 join failed');

  await sendMsg(harness.roomDo, specWs, { type: 'JOIN_ROOM', name: 'Watcher', asSpectator: true });
  await sendMsg(harness.roomDo, p1Ws, { type: 'START_GAME' });
  return {
    ...harness,
    registry,
    p1Ws,
    p2Ws,
    specWs,
    p1Id: created.playerId,
    p2Id: p2Welcome.playerId,
  };
}

async function dispatchDuelMoves(
  match: Awaited<ReturnType<typeof setupDuelMatch>>,
  count: number,
): Promise<void> {
  for (let i = 0; i < count; i++) {
    const actingWs = i % 2 === 0 ? match.p1Ws : match.p2Ws;
    const actingId = i % 2 === 0 ? match.p1Id : match.p2Id;
    await sendMsg(match.roomDo, actingWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'SUBMIT_MOVE', playerId: actingId, value: i + 1 },
    });
  }
}

async function setupThreeViewerRoom(
  roomCode: string,
  gameId: string,
  gameConfig: Record<string, unknown>,
) {
  const harness = createDoHarness();
  const created = await harness.roomDo.createRoom(roomCode, {
    gameId,
    hostName: 'Host',
    turnTimerSeconds: 25,
    gameConfig,
  });
  if (!created.ok) throw new Error('create failed');
  const hostWs = createFakeSocket();
  const guestWs = createFakeSocket();
  const specWs = createFakeSocket();
  harness.sockets.push(hostWs, guestWs, specWs);

  await sendMsg(harness.roomDo, hostWs, {
    type: 'JOIN_ROOM',
    name: 'Host',
    seatToken: created.seatToken,
  });
  await sendMsg(harness.roomDo, guestWs, { type: 'JOIN_ROOM', name: 'Guest' });
  const guestId = lastOfType(guestWs, 'WELCOME')?.playerId;
  if (!guestId) throw new Error('guest join failed');
  await sendMsg(harness.roomDo, specWs, {
    type: 'JOIN_ROOM',
    name: 'Viewer',
    asSpectator: true,
  });
  await sendMsg(harness.roomDo, hostWs, { type: 'START_GAME' });
  return { ...harness, hostWs, guestWs, specWs, hostId: created.playerId, guestId };
}

function createTestEnv() {
  const rooms = new Map<string, GameRoomDO>();
  return {
    GAME_ROOM: {
      getByName(code: string) {
        let instance = rooms.get(code);
        if (!instance) {
          instance = createDoHarness().roomDo;
          rooms.set(code, instance);
        }
        return instance;
      },
    },
  } as unknown as Env;
}

describe('GameRoomDO & Worker routes', () => {
  it('handles HTTP routes and rejects unknown gameId or invalid gameConfig with 400', async () => {
    const env = createTestEnv();
    const optRes = await callWorker(
      new Request('https://example.com/api/rooms', { method: 'OPTIONS' }),
      env,
    );
    expect(optRes.status).toBe(204);

    const post = (body: unknown) =>
      callWorker(
        new Request('https://example.com/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        env,
      );

    expect((await post({ gameId: 'nonexistent-game', hostName: 'Tri' })).status).toBe(400);
    expect(
      (await post({ gameId: 'monopoly', hostName: 'Tri', gameConfig: { mapId: 'mars' } })).status,
    ).toBe(400);

    const createRes = await post({
      gameId: 'monopoly',
      hostName: 'Tri',
      turnTimerSeconds: 30,
      gameConfig: { mapId: 'vietnam' },
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { roomCode: string };
    const previewRes = await callWorker(
      new Request(`https://example.com/api/rooms/${created.roomCode}`),
      env,
    );
    expect(previewRes.status).toBe(200);
    expect(await previewRes.json()).toMatchObject({
      gameId: 'monopoly',
      seatCount: 1,
      maxSeats: 6,
      playerNames: ['Tri'],
    });
  });

  it('persists room_state across reload, skips writes on emote, and purges idle rooms', async () => {
    const storage = createFakeStorage();
    const { roomDo } = createDoHarness(storage);
    const created = await roomDo.createRoom('XYZ234', {
      gameId: 'monopoly',
      hostName: 'Host',
      turnTimerSeconds: 30,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const reloaded = createDoHarness(storage);
    const hostWs = createFakeSocket();
    reloaded.sockets.push(hostWs);
    await sendMsg(reloaded.roomDo, hostWs, {
      type: 'JOIN_ROOM',
      name: 'Host',
      seatToken: created.seatToken,
    });
    const writesBeforeEmote = storage.getWriteCount();
    await sendMsg(reloaded.roomDo, hostWs, { type: 'SEND_EMOTE', emoteId: 'gg' });
    expect(storage.getWriteCount()).toBe(writesBeforeEmote);

    await sendMsg(reloaded.roomDo, hostWs, { type: 'ADD_BOT', personality: 'balanced' });
    await sendMsg(reloaded.roomDo, hostWs, { type: 'START_GAME' });
    await sendMsg(reloaded.roomDo, hostWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'ROLL_DICE', playerId: created.playerId },
      clientSeq: 1,
    });
    const last = parseSent(hostWs).at(-1);
    expect(last?.type).toBe('EVENTS_BROADCAST');
    if (last?.type === 'EVENTS_BROADCAST') {
      expect((last.gameState as { seed: number }).seed).toBe(0);
    }

    const idle = createDoHarness(createFakeStorage());
    await idle.roomDo.createRoom('OLD234', { gameId: 'monopoly', hostName: 'OldHost' });
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3 * 60 * 60 * 1000);
    await idle.roomDo.alarm();
    expect(idle.storage.getRow()).toBeNull();
    vi.restoreAllMocks();
  });

  it('projects hidden info and events per viewer and tracks spectator count without writes', async () => {
    const match = await setupDuelMatch(12);
    const specWelcome = parseSent(match.specWs).find((m) => m.type === 'WELCOME');
    expect(specWelcome?.type).toBe('WELCOME');
    if (specWelcome?.type === 'WELCOME') {
      expect(specWelcome.isSpectator).toBe(true);
      expect(specWelcome.room.spectatorCount).toBe(1);
    }

    const p1Sync = lastOfType(match.p1Ws, 'ROOM_SYNC');
    const p2Sync = lastOfType(match.p2Ws, 'ROOM_SYNC');
    const specSync = lastOfType(match.specWs, 'ROOM_SYNC');
    if (!p1Sync || !p2Sync || !specSync) throw new Error('missing ROOM_SYNC');

    expect(Object.keys((p1Sync.room.gameState as DuelView).secrets)).toEqual([match.p1Id]);
    expect(Object.keys((p2Sync.room.gameState as DuelView).secrets)).toEqual([match.p2Id]);
    expect((specSync.room.gameState as DuelView).secrets).toEqual({});

    expect(lastOfType(match.p1Ws, 'EVENTS_BROADCAST')?.events).toHaveLength(1);
    expect(lastOfType(match.specWs, 'EVENTS_BROADCAST')?.events).toHaveLength(0);

    const writesBeforeSpecDc = match.storage.getWriteCount();
    match.specWs.closed = true;
    await match.roomDo.webSocketClose(match.specWs as unknown as WebSocket);
    expect(match.storage.getWriteCount()).toBe(writesBeforeSpecDc);
    expect(lastOfType(match.p1Ws, 'ROOM_SYNC')?.room.spectatorCount).toBe(0);
  });

  it('times out all pending simultaneous human actors in a single alarm()', async () => {
    const match = await setupDuelMatch(12);
    const deadline = match.storage.getAlarm()!;
    vi.spyOn(Date, 'now').mockReturnValue(deadline + 1_000);
    await match.roomDo.alarm();
    vi.restoreAllMocks();

    const lastEv = lastOfType(match.p1Ws, 'EVENTS_BROADCAST');
    expect((lastEv?.gameState as DuelView | undefined)?.round).toBe(2);
    expect((lastEv?.gameState as DuelView | undefined)?.moveCount).toBe(2);
  });

  it('switches games via SWITCH_GAME and rejects invalid role, phase, or excess seats', async () => {
    const registry = createDuelRegistry();
    const harness = createDoHarness(createFakeStorage(), registry);
    const created = await harness.roomDo.createRoom('SWC234', {
      gameId: 'monopoly',
      hostName: 'Host',
    });
    if (!created.ok) throw new Error('create failed');
    const hostWs = createFakeSocket();
    const g1Ws = createFakeSocket();
    const g2Ws = createFakeSocket();
    harness.sockets.push(hostWs, g1Ws, g2Ws);
    await sendMsg(harness.roomDo, hostWs, {
      type: 'JOIN_ROOM',
      name: 'Host',
      seatToken: created.seatToken,
    });
    await sendMsg(harness.roomDo, g1Ws, { type: 'JOIN_ROOM', name: 'G1' });
    await sendMsg(harness.roomDo, g2Ws, { type: 'JOIN_ROOM', name: 'G2' });

    await sendMsg(harness.roomDo, hostWs, { type: 'SWITCH_GAME', gameId: 'secret-duel' });
    expect(parseSent(hostWs).at(-1)).toMatchObject({ type: 'ERROR', code: 'TOO_MANY_PLAYERS' });

    const g2Welcome = lastOfType(g2Ws, 'WELCOME');
    if (!g2Welcome?.playerId) throw new Error('g2 join failed');
    await sendMsg(harness.roomDo, hostWs, { type: 'REMOVE_SEAT', playerId: g2Welcome.playerId });
    expect(g2Ws.closed).toBe(true);

    await sendMsg(harness.roomDo, g1Ws, { type: 'SWITCH_GAME', gameId: 'secret-duel' });
    expect(parseSent(g1Ws).at(-1)).toMatchObject({ type: 'ERROR', code: 'FORBIDDEN' });

    await sendMsg(harness.roomDo, hostWs, { type: 'SWITCH_GAME', gameId: 'secret-duel' });
    expect(lastOfType(hostWs, 'ROOM_SYNC')?.room.gameId).toBe('secret-duel');
  });

  it('checkpoints SQLite lazily across 10 commands and flushes on disconnect or finish', async () => {
    const match = await setupDuelMatch(20);
    const writesStart = match.storage.getWriteCount();
    await dispatchDuelMoves(match, 10);
    expect(match.storage.getWriteCount() - writesStart).toBeLessThanOrEqual(2);

    const writesBeforeDc = match.storage.getWriteCount();
    match.p2Ws.closed = true;
    await match.roomDo.webSocketClose(match.p2Ws as unknown as WebSocket);
    expect(match.storage.getWriteCount()).toBe(writesBeforeDc + 1);
    const afterDcSaved = JSON.parse(match.storage.getRow()!.payload) as {
      gameState: { moveCount: number };
    };
    expect(afterDcSaved.gameState.moveCount).toBe(10);

    await sendMsg(match.roomDo, match.p1Ws, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'FINISH_NOW', playerId: match.p1Id },
    });
    const finalVersion = lastOfType(match.p1Ws, 'ROOM_SYNC')?.room.version ?? -1;
    const recovered = createDoHarness(match.storage, match.registry);
    expect((await recovered.roomDo.getPreview())?.status).toBe('finished');
    const saved = JSON.parse(match.storage.getRow()!.payload) as {
      version: number;
      gameState: { moveCount: number };
    };
    expect(saved.version).toBe(finalVersion);
    expect(saved.gameState.moveCount).toBe(10);
  });

  it('preserves turn deadline across Monopoly management commands and switches after finish', async () => {
    const registry = createDuelRegistry();
    const harness = createDoHarness(createFakeStorage(), registry);
    const created = await harness.roomDo.createRoom('MGT234', {
      gameId: 'monopoly',
      hostName: 'Host',
      turnTimerSeconds: 45,
    });
    if (!created.ok) throw new Error('create failed');
    const hostWs = createFakeSocket();
    harness.sockets.push(hostWs);
    await sendMsg(harness.roomDo, hostWs, {
      type: 'JOIN_ROOM',
      name: 'Host',
      seatToken: created.seatToken,
    });
    await sendMsg(harness.roomDo, hostWs, { type: 'ADD_BOT', personality: 'balanced' });
    await sendMsg(harness.roomDo, hostWs, { type: 'START_GAME' });
    await sendMsg(harness.roomDo, hostWs, { type: 'EXTEND_TURN_TIMER' });
    const deadline = lastOfType(hostWs, 'ROOM_SYNC')?.room.turnDeadlineMs ?? null;
    expect(deadline).not.toBeNull();

    await sendMsg(harness.roomDo, hostWs, {
      type: 'DISPATCH_COMMAND',
      command: {
        type: 'UPDATE_TRADE_PREFERENCES',
        playerId: created.playerId,
        autoDeclineBotTrades: true,
      },
    });
    expect(lastOfType(hostWs, 'EVENTS_BROADCAST')?.turnDeadlineMs).toBe(deadline);

    await sendMsg(harness.roomDo, hostWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'CONCEDE', playerId: created.playerId },
    });
    await sendMsg(harness.roomDo, hostWs, { type: 'SWITCH_GAME', gameId: 'secret-duel' });
    expect(lastOfType(hostWs, 'ROOM_SYNC')?.room.gameId).toBe('secret-duel');
  });

  it('hosts a live UNO room via DEFAULT_GAME_REGISTRY with strict hidden-hand projection', async () => {
    const harness = createDoHarness();
    const created = await harness.roomDo.createRoom('UNO234', {
      gameId: 'uno',
      hostName: 'Host',
      turnTimerSeconds: 30,
      gameConfig: { handSize: 7, stackDrawTwo: true, stackWildFour: false },
    });
    if (!created.ok) throw new Error('create failed');
    const hostWs = createFakeSocket();
    const guestWs = createFakeSocket();
    const specWs = createFakeSocket();
    harness.sockets.push(hostWs, guestWs, specWs);

    await sendMsg(harness.roomDo, hostWs, {
      type: 'JOIN_ROOM',
      name: 'Host',
      seatToken: created.seatToken,
    });
    await sendMsg(harness.roomDo, guestWs, { type: 'JOIN_ROOM', name: 'Guest' });
    await sendMsg(harness.roomDo, specWs, {
      type: 'JOIN_ROOM',
      name: 'Viewer',
      asSpectator: true,
    });
    await sendMsg(harness.roomDo, hostWs, { type: 'START_GAME' });

    const hostView = lastOfType(hostWs, 'ROOM_SYNC')?.room.gameState as {
      myHand: Array<{ id: string }>;
      handCounts: Record<string, number>;
    };
    const guestView = lastOfType(guestWs, 'ROOM_SYNC')?.room.gameState as {
      myHand: Array<{ id: string }>;
      handCounts: Record<string, number>;
    };
    const specView = lastOfType(specWs, 'ROOM_SYNC')?.room.gameState as {
      myHand: Array<{ id: string }>;
    };
    expect(hostView.myHand).toHaveLength(7);
    expect(guestView.myHand).toHaveLength(7);
    expect(specView.myHand).toHaveLength(0);
    const guestIds = new Set(guestView.myHand.map((c) => c.id));
    expect(hostView.myHand.some((c) => guestIds.has(c.id))).toBe(false);
    expect(lastOfType(hostWs, 'ROOM_SYNC')?.room.spectatorCount).toBe(1);
  });

  it('hosts a live Bau Cua room via DEFAULT_GAME_REGISTRY across simultaneous betting and reveal', async () => {
    const harness = createDoHarness();
    const created = await harness.roomDo.createRoom('BCU234', {
      gameId: 'bau-cua',
      hostName: 'Host',
      turnTimerSeconds: 25,
      gameConfig: { maxRounds: 2, startingChips: 1000 },
    });
    if (!created.ok) throw new Error('create failed');
    const hostWs = createFakeSocket();
    const guestWs = createFakeSocket();
    harness.sockets.push(hostWs, guestWs);

    await sendMsg(harness.roomDo, hostWs, {
      type: 'JOIN_ROOM',
      name: 'Host',
      seatToken: created.seatToken,
    });
    await sendMsg(harness.roomDo, guestWs, { type: 'JOIN_ROOM', name: 'Guest' });
    const guestId = lastOfType(guestWs, 'WELCOME')?.playerId;
    if (!guestId) throw new Error('guest join failed');
    await sendMsg(harness.roomDo, hostWs, { type: 'START_GAME' });

    await sendMsg(harness.roomDo, hostWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'PLACE_BET', playerId: created.playerId, mascot: 'bau', amount: 100 },
    });
    await sendMsg(harness.roomDo, guestWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'PLACE_BET', playerId: guestId, mascot: 'cua', amount: 200 },
    });
    await sendMsg(harness.roomDo, hostWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'LOCK_BET', playerId: created.playerId },
    });
    await sendMsg(harness.roomDo, guestWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'LOCK_BET', playerId: guestId },
    });

    const revealed = lastOfType(hostWs, 'EVENTS_BROADCAST')?.gameState as Record<string, unknown>;
    expect(revealed.phase).toBe('REVEALED');
    expect(revealed.lastDice).toHaveLength(3);
    expect('rngState' in revealed).toBe(false);

    await sendMsg(harness.roomDo, hostWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'NEXT_ROUND', playerId: created.playerId },
    });
    const roundTwo = lastOfType(hostWs, 'EVENTS_BROADCAST')?.gameState as Record<string, unknown>;
    expect(roundTwo.phase).toBe('BETTING');
    expect(roundTwo.round).toBe(2);
  });

  it('hosts a live Lo To room via DEFAULT_GAME_REGISTRY with hidden drawPile stripped', async () => {
    const harness = createDoHarness();
    const created = await harness.roomDo.createRoom('LTO234', {
      gameId: 'lo-to',
      hostName: 'Host',
      turnTimerSeconds: 12,
      gameConfig: { autoMark: true },
    });
    if (!created.ok) throw new Error('create failed');
    const hostWs = createFakeSocket();
    const guestWs = createFakeSocket();
    const specWs = createFakeSocket();
    harness.sockets.push(hostWs, guestWs, specWs);

    await sendMsg(harness.roomDo, hostWs, {
      type: 'JOIN_ROOM',
      name: 'Host',
      seatToken: created.seatToken,
    });
    await sendMsg(harness.roomDo, guestWs, { type: 'JOIN_ROOM', name: 'Guest' });
    await sendMsg(harness.roomDo, specWs, {
      type: 'JOIN_ROOM',
      name: 'Viewer',
      asSpectator: true,
    });
    await sendMsg(harness.roomDo, hostWs, { type: 'START_GAME' });

    const initialHostView = lastOfType(hostWs, 'ROOM_SYNC')?.room.gameState as Record<
      string,
      unknown
    >;
    const callerId = initialHostView.callerPlayerId as string;
    const callerWs = callerId === created.playerId ? hostWs : guestWs;
    await sendMsg(harness.roomDo, callerWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'DRAW_NUMBER', playerId: callerId },
    });

    const hostView = lastOfType(hostWs, 'EVENTS_BROADCAST')?.gameState as Record<string, unknown>;
    const guestView = lastOfType(guestWs, 'EVENTS_BROADCAST')?.gameState as Record<string, unknown>;
    const specView = lastOfType(specWs, 'EVENTS_BROADCAST')?.gameState as Record<string, unknown>;
    expect(hostView.calledNumbers).toHaveLength(1);
    expect(specView.calledNumbers).toHaveLength(1);
    for (const view of [hostView, guestView, specView]) {
      expect('drawPile' in view).toBe(false);
      expect('rngState' in view).toBe(false);
    }
    expect(lastOfType(hostWs, 'ROOM_SYNC')?.room.spectatorCount).toBe(1);
  });

  it('hosts a live Tien Len room via DEFAULT_GAME_REGISTRY with sorted private hands', async () => {
    const room = await setupThreeViewerRoom('TLN234', 'tien-len', { requireLowestOpening: true });
    const hostRaw = lastOfType(room.hostWs, 'ROOM_SYNC')?.room.gameState as Record<string, unknown>;
    const guestRaw = lastOfType(room.guestWs, 'ROOM_SYNC')?.room.gameState as Record<
      string,
      unknown
    >;
    const specRaw = lastOfType(room.specWs, 'ROOM_SYNC')?.room.gameState as Record<string, unknown>;
    const hostView = hostRaw as unknown as TienLenPlayerView;
    const guestView = guestRaw as unknown as TienLenPlayerView;
    const specView = specRaw as unknown as TienLenPlayerView;

    expect(hostView.myHand).toHaveLength(13);
    expect(guestView.myHand).toHaveLength(13);
    expect(specView.myHand).toHaveLength(0);
    expect(hostView.myHand.map((c) => c.id)).toEqual(
      sortTienLenCards(hostView.myHand).map((c) => c.id),
    );
    expect(guestView.myHand.map((c) => c.id)).toEqual(
      sortTienLenCards(guestView.myHand).map((c) => c.id),
    );
    const guestIds = new Set(guestView.myHand.map((c) => c.id));
    expect(hostView.myHand.some((c) => guestIds.has(c.id))).toBe(false);
    for (const raw of [hostRaw, guestRaw, specRaw]) {
      expect('rngState' in raw).toBe(false);
    }
    expect(lastOfType(room.hostWs, 'ROOM_SYNC')?.room.spectatorCount).toBe(1);
  });

  it('hosts a live Xi Dach room via DEFAULT_GAME_REGISTRY across bet lock and deal', async () => {
    const room = await setupThreeViewerRoom('XDC234', 'xi-dach', {
      startingChips: 1000,
      maxRounds: 4,
    });
    await sendMsg(room.roomDo, room.guestWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'PLACE_BET', playerId: room.guestId, amount: 100 },
    });
    await sendMsg(room.roomDo, room.guestWs, {
      type: 'DISPATCH_COMMAND',
      command: { type: 'LOCK_BET', playerId: room.guestId },
    });

    const hostRaw = lastOfType(room.hostWs, 'EVENTS_BROADCAST')?.gameState as Record<
      string,
      unknown
    >;
    const guestRaw = lastOfType(room.guestWs, 'EVENTS_BROADCAST')?.gameState as Record<
      string,
      unknown
    >;
    const specRaw = lastOfType(room.specWs, 'EVENTS_BROADCAST')?.gameState as Record<
      string,
      unknown
    >;
    const specView = specRaw as unknown as XiDachPlayerView;

    expect(['PLAYER_TURNS', 'DEALER_TURN', 'REVEALED', 'GAME_OVER']).toContain(specView.phase);
    expect(specView.dealerId).toBe(room.hostId);
    for (const raw of [hostRaw, guestRaw, specRaw]) {
      expect('rngState' in raw).toBe(false);
      expect('drawPile' in raw).toBe(false);
    }
    if (specView.phase === 'PLAYER_TURNS' || specView.phase === 'DEALER_TURN') {
      expect(specView.myHand).toHaveLength(0);
      expect(specView.revealedHands).toBeNull();
    }
    expect(lastOfType(room.hostWs, 'ROOM_SYNC')?.room.spectatorCount).toBe(1);
  });
});
