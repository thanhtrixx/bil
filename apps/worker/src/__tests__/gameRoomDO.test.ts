import type { ServerWsMessage } from '@bil/engine';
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

import { GameRoomDO } from '../GameRoomDO';
import worker from '../index';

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
    send(data: string) {
      sock.sent.push(data);
    },
    close() {
      sock.closed = true;
    },
    serializeAttachment(att: unknown) {
      sock.attachment = att;
    },
    deserializeAttachment() {
      return sock.attachment;
    },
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
        toArray(): T[] {
          if (normalized.startsWith('SELECT PAYLOAD FROM ROOM_STATE')) {
            return row ? ([{ payload: row.payload }] as T[]) : [];
          }
          return [];
        },
      };
    },
  };

  return {
    sql,
    getWriteCount: () => writeCount,
    getAlarm: () => alarmMs,
    getRow: () => row,
    async setAlarm(ms: number) {
      alarmMs = ms;
    },
    async deleteAlarm() {
      alarmMs = null;
    },
  };
}

function createDoHarness(storage = createFakeStorage()) {
  const sockets: FakeSocket[] = [];
  const ctx = {
    storage,
    blockConcurrencyWhile: (fn: () => Promise<void>) => fn(),
    acceptWebSocket(ws: FakeSocket) {
      sockets.push(ws);
    },
    getWebSockets() {
      return sockets.filter((s) => !s.closed);
    },
  };
  const roomDo = new GameRoomDO(ctx as unknown as DurableObjectState, {} as Env);
  return { roomDo, storage, sockets };
}

function parseSent(ws: FakeSocket): ServerWsMessage[] {
  return ws.sent.map((raw) => JSON.parse(raw) as ServerWsMessage);
}

function callWorker(request: Request, env: Env): Promise<Response> | Response {
  return worker.fetch!(
    request as unknown as Request<unknown, IncomingRequestCfProperties<unknown>>,
    env,
    {} as ExecutionContext,
  );
}

describe('GameRoomDO & Worker routes', () => {
  it('handles HTTP routes: OPTIONS, /api/health, POST /api/rooms, GET /api/rooms/:code', async () => {
    const rooms = new Map<string, GameRoomDO>();
    const env = {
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

    const optRes = await callWorker(
      new Request('https://example.com/api/rooms', { method: 'OPTIONS' }),
      env,
    );
    expect(optRes.status).toBe(204);

    const healthRes = await callWorker(new Request('https://example.com/api/health'), env);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true, service: 'bil-multiplayer' });

    const createRes = await callWorker(
      new Request('https://example.com/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostName: 'Tri', mapId: 'vietnam', turnTimerSeconds: 30 }),
      }),
      env,
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      roomCode: string;
      playerId: string;
      seatToken: string;
    };
    expect(created.roomCode).toHaveLength(6);

    const previewRes = await callWorker(
      new Request(`https://example.com/api/rooms/${created.roomCode}`),
      env,
    );
    expect(previewRes.status).toBe(200);
    const preview = (await previewRes.json()) as { seatCount: number; playerNames: string[] };
    expect(preview.seatCount).toBe(1);
    expect(preview.playerNames).toEqual(['Tri']);

    const missingRes = await callWorker(new Request('https://example.com/api/rooms/AAAAAA'), env);
    expect(missingRes.status).toBe(404);
  });

  it('persists SQLite room_state across DO reload, skips SQLite write on SEND_EMOTE, and runs bot alarm', async () => {
    const storage = createFakeStorage();
    const { roomDo, sockets } = createDoHarness(storage);

    const created = await roomDo.createRoom('XYZ234', { hostName: 'Host', turnTimerSeconds: 30 });
    expect(storage.getWriteCount()).toBe(1);
    expect(storage.getRow()).not.toBeNull();

    // Reload a fresh GameRoomDO instance from the same SQLite storage
    const reloaded = createDoHarness(storage);
    const preview = await reloaded.roomDo.getPreview();
    expect(preview?.roomCode).toBe('XYZ234');
    expect(preview?.playerNames).toEqual(['Host']);

    // Connect host via seatToken
    const hostWs = createFakeSocket();
    reloaded.sockets.push(hostWs);
    await reloaded.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'JOIN_ROOM', name: 'Host', seatToken: created.seatToken }),
    );
    const welcome = parseSent(hostWs)[0];
    expect(welcome?.type).toBe('WELCOME');

    // SEND_EMOTE must NOT write to SQLite
    const writesBeforeEmote = storage.getWriteCount();
    await reloaded.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'SEND_EMOTE', emoteId: 'gg' }),
    );
    expect(storage.getWriteCount()).toBe(writesBeforeEmote);
    const emoteMsg = parseSent(hostWs).at(-1);
    expect(emoteMsg).toEqual({
      type: 'EMOTE_BROADCAST',
      playerId: created.playerId,
      emoteId: 'gg',
    });

    // Add bot and start game
    await reloaded.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'ADD_BOT', personality: 'balanced' }),
    );
    await reloaded.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'START_GAME' }),
    );

    // Host rolls dice, then ends or triggers bot alarm if turn advances
    await reloaded.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({
        type: 'DISPATCH_COMMAND',
        command: { type: 'ROLL_DICE', playerId: created.playerId },
        clientSeq: 1,
      }),
    );

    const lastBroadcast = parseSent(hostWs).at(-1);
    expect(lastBroadcast?.type).toBe('EVENTS_BROADCAST');
    if (lastBroadcast?.type === 'EVENTS_BROADCAST') {
      expect(lastBroadcast.gameState.seed).toBe(0);
      expect(lastBroadcast.gameState.rngState).toBe(0);
      expect(lastBroadcast.gameState.chanceDeck).toEqual([]);
      expect(lastBroadcast.gameState.chestDeck).toEqual([]);
    }

    // Also test idle room purge after 2 hours
    const idleHarness = createDoHarness(createFakeStorage());
    await idleHarness.roomDo.createRoom('OLD234', { hostName: 'OldHost' });
    const row = idleHarness.storage.getRow();
    expect(row).not.toBeNull();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3 * 60 * 60 * 1000);
    await idleHarness.roomDo.alarm();
    expect(idleHarness.storage.getRow()).toBeNull();
    vi.restoreAllMocks();
    expect(sockets).toHaveLength(0);
  });

  it('closes kicked guest WebSocket on REMOVE_SEAT and preserves timer across management commands', async () => {
    const harness = createDoHarness();
    const created = await harness.roomDo.createRoom('KCK234', {
      hostName: 'Host',
      turnTimerSeconds: 45,
    });
    const hostWs = createFakeSocket();
    const guestWs = createFakeSocket();
    harness.sockets.push(hostWs, guestWs);

    await harness.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'JOIN_ROOM', name: 'Host', seatToken: created.seatToken }),
    );
    await harness.roomDo.webSocketMessage(
      guestWs as unknown as WebSocket,
      JSON.stringify({ type: 'JOIN_ROOM', name: 'Guest' }),
    );

    const guestWelcome = parseSent(guestWs).find((m) => m.type === 'WELCOME');
    expect(guestWelcome?.type).toBe('WELCOME');
    if (guestWelcome?.type !== 'WELCOME') return;

    await harness.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'REMOVE_SEAT', playerId: guestWelcome.playerId }),
    );
    const kickedErr = parseSent(guestWs).find(
      (m) => m.type === 'ERROR' && m.code === 'REMOVED_FROM_ROOM',
    );
    expect(kickedErr).toBeDefined();
    expect(guestWs.closed).toBe(true);

    // Add bot and start game, extend timer, then dispatch UPDATE_TRADE_PREFERENCES -> timer must NOT reset
    await harness.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'ADD_BOT', personality: 'balanced' }),
    );
    await harness.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'START_GAME' }),
    );
    await harness.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({ type: 'EXTEND_TURN_TIMER' }),
    );
    const afterExtend = parseSent(hostWs).at(-1);
    expect(afterExtend?.type).toBe('ROOM_SYNC');
    const extendedDeadline =
      afterExtend?.type === 'ROOM_SYNC' ? afterExtend.room.turnDeadlineMs : null;
    expect(extendedDeadline).not.toBeNull();

    await harness.roomDo.webSocketMessage(
      hostWs as unknown as WebSocket,
      JSON.stringify({
        type: 'DISPATCH_COMMAND',
        command: {
          type: 'UPDATE_TRADE_PREFERENCES',
          playerId: created.playerId,
          autoDeclineBotTrades: true,
        },
      }),
    );
    const afterPref = parseSent(hostWs).at(-1);
    expect(afterPref?.type).toBe('EVENTS_BROADCAST');
    if (afterPref?.type === 'EVENTS_BROADCAST') {
      expect(afterPref.turnDeadlineMs).toBe(extendedDeadline);
      expect(afterPref.timerExtendedThisTurn).toBe(true);
    }
  });
});
