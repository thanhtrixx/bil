import { DurableObject } from 'cloudflare:workers';
import {
  type AnyGameDefinition,
  type GameRegistry,
  type GenericClientWsMessage,
  GenericClientWsMessageSchema,
  type GenericCreateRoomBody,
  type GenericRoomPreview,
} from '@bil/game-core';
import { DEFAULT_GAME_REGISTRY } from './_internal/gameRegistry';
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
} from './_internal/lobbyLogic';
import {
  allowEmote,
  dispatchPlayerCommand,
  extendTurnTimer,
  resumeControl,
  startGame,
} from './_internal/matchLogic';
import { computeNextAlarmMs, runPlayingAlarm } from './_internal/roomAlarm';
import {
  broadcastEventsMessage,
  broadcastRoomSyncMessage,
  countSpectators,
  getWsAttachment,
  sendEncodedToAll,
  sendJson,
  type WsAttachment,
} from './_internal/roomBroadcast';
import {
  IDLE_TIMEOUT_MS,
  migrateRoomState,
  type RoomInternalState,
  SQLITE_CHECKPOINT_INTERVAL,
  toProjectedSnapshot,
  toRoomPreview,
} from './_internal/roomTypes';

type CreateRoomResult =
  | { ok: true; roomCode: string; playerId: string; seatToken: string }
  | { ok: false; code: string; message: string };

/** Authoritative multi-game multiplayer room Durable Object with SQLite checkpointing and hibernation. */
export class GameRoomDO extends DurableObject<Env> {
  private readonly registry: GameRegistry;
  private room: RoomInternalState | null = null;
  private emoteHistory = new Map<string, number[]>();
  private dirtyCommands = 0;

  /** Restore persisted room state from Durable Object SQLite storage before handling requests. */
  constructor(ctx: DurableObjectState, env: Env, registry: GameRegistry = DEFAULT_GAME_REGISTRY) {
    super(ctx, env);
    this.registry = registry;
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS room_state (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, updated_at INTEGER NOT NULL)',
      );
      const rows = this.ctx.storage.sql
        .exec<{ payload: string }>('SELECT payload FROM room_state WHERE id = 1')
        .toArray();
      if (rows[0]?.payload) {
        const { room, migrated } = migrateRoomState(JSON.parse(rows[0].payload));
        this.room = room;
        if (migrated) {
          this.persistRoom(room.lastActivityMs || Date.now(), true);
        }
      }
    });
  }

  /** Initialize a new room via Worker RPC and persist it to SQLite. */
  async createRoom(roomCode: string, options: GenericCreateRoomBody): Promise<CreateRoomResult> {
    const def = this.registry.get(options.gameId ?? 'monopoly');
    if (!def) {
      return { ok: false, code: 'UNKNOWN_GAME', message: `Unknown gameId "${options.gameId}".` };
    }
    const nowMs = Date.now();
    const created = createInitialRoom(roomCode, options, def, nowMs);
    if (!created.ok) return created;

    this.room = created.room;
    this.persistRoom(nowMs, true);
    await this.scheduleNextAlarm();
    return {
      ok: true,
      roomCode,
      playerId: created.hostPlayerId,
      seatToken: created.hostSeatToken,
    };
  }

  /** Return a public room preview via Worker RPC, or null if the room does not exist. */
  async getPreview(): Promise<GenericRoomPreview | null> {
    if (!this.room) return null;
    return toRoomPreview(this.room, this.registry.require(this.room.gameId));
  }

  /** Handle WebSocket upgrade requests using the WebSocket Hibernation API. */
  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }
    if (!this.room) {
      return new Response('Room not found', { status: 404 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null, isSpectator: false } satisfies WsAttachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Process incoming hibernatable WebSocket messages validated against GenericClientWsMessageSchema. */
  override async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    if (!this.room) {
      this.sendError(ws, 'ROOM_NOT_FOUND', 'Room no longer exists.');
      return;
    }
    const parsed = this.parseClientMessage(rawMessage);
    if (!parsed) {
      this.sendError(ws, 'INVALID_MESSAGE', 'Malformed client WebSocket payload.');
      return;
    }
    await this.routeClientMessage(ws, parsed);
  }

  /** Handle seat disconnect or spectator departure when a WebSocket closes. */
  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  /** Handle seat disconnect or spectator departure when a WebSocket errors. */
  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  /** Execute bot turns, multi-actor human timeouts, AFK takeover, and 2-hour idle cleanup. */
  override async alarm(): Promise<void> {
    if (!this.room) return;
    const nowMs = Date.now();
    const def = this.registry.require(this.room.gameId);

    if (this.room.status === 'playing' && this.room.gameState !== null) {
      runPlayingAlarm(this.room, def, nowMs, {
        getSockets: () => this.ctx.getWebSockets(),
        setRoom: (nextRoom) => {
          this.room = nextRoom;
        },
        persist: (ts, force) => this.persistRoom(ts, force),
      });
      await this.scheduleNextAlarm();
      return;
    }

    if (nowMs - this.room.lastActivityMs >= IDLE_TIMEOUT_MS) {
      if (this.dirtyCommands > 0) this.persistRoom(nowMs, true);
      this.purgeRoom();
      return;
    }
    await this.scheduleNextAlarm();
  }

  private async handleDisconnect(ws: WebSocket): Promise<void> {
    if (!this.room) return;
    const att = getWsAttachment(ws);
    const def = this.registry.require(this.room.gameId);
    const sockets = this.ctx.getWebSockets();
    if (att.isSpectator) {
      broadcastRoomSyncMessage(sockets, this.room, def, {
        exclude: ws,
        spectatorCount: countSpectators(sockets, ws),
      });
      return;
    }
    if (!att.playerId) return;

    const stillOpen = sockets.some(
      (sock) => sock !== ws && getWsAttachment(sock).playerId === att.playerId,
    );
    if (stillOpen) return;

    const nowMs = Date.now();
    this.room = setSeatConnected(this.room, att.playerId, false, nowMs);
    this.persistRoom(nowMs, true);
    broadcastRoomSyncMessage(sockets, this.room, def);
  }

  private parseClientMessage(raw: string | ArrayBuffer): GenericClientWsMessage | null {
    try {
      const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
      const res = GenericClientWsMessageSchema.safeParse(JSON.parse(text));
      return res.success ? res.data : null;
    } catch {
      return null;
    }
  }

  private async routeClientMessage(ws: WebSocket, msg: GenericClientWsMessage): Promise<void> {
    const room = this.room!;
    const def = this.registry.require(room.gameId);
    const nowMs = Date.now();

    if (msg.type === 'JOIN_ROOM') {
      await this.handleJoin(ws, room, def, msg, nowMs);
      return;
    }
    const att = getWsAttachment(ws);
    if (!att.playerId) {
      const code = att.isSpectator ? 'SPECTATOR_READ_ONLY' : 'UNAUTHENTICATED';
      this.sendError(ws, code, 'Only seated players can send this message.');
      return;
    }
    if (msg.type === 'SEND_EMOTE') {
      this.handleEmote(ws, att.playerId, msg.emoteId, nowMs);
      return;
    }
    if (msg.type === 'DISPATCH_COMMAND') {
      await this.handleDispatchCommand(ws, room, def, att.playerId, msg, nowMs);
      return;
    }
    await this.handleRoomMutation(ws, room, def, att.playerId, msg, nowMs);
  }

  private async handleJoin(
    ws: WebSocket,
    room: RoomInternalState,
    def: AnyGameDefinition,
    msg: Extract<GenericClientWsMessage, { type: 'JOIN_ROOM' }>,
    nowMs: number,
  ): Promise<void> {
    if (msg.asSpectator) {
      this.handleSpectatorJoin(ws, room, def);
      return;
    }
    const res = joinRoom(room, def, msg, nowMs);
    if (!res.ok) {
      this.sendError(ws, res.code, res.message);
      return;
    }
    this.room = res.room;
    ws.serializeAttachment({ playerId: res.playerId, isSpectator: false } satisfies WsAttachment);
    this.persistRoom(nowMs, true);
    const sockets = this.ctx.getWebSockets();
    const spectatorCount = countSpectators(sockets);
    sendJson(ws, {
      type: 'WELCOME',
      playerId: res.playerId,
      seatToken: res.seatToken,
      isHost: res.isHost,
      isSpectator: false,
      room: toProjectedSnapshot(res.room, def, res.playerId, spectatorCount),
    });
    broadcastRoomSyncMessage(sockets, res.room, def, { exclude: ws, spectatorCount });
    await this.scheduleNextAlarm();
  }

  private handleSpectatorJoin(
    ws: WebSocket,
    room: RoomInternalState,
    def: AnyGameDefinition,
  ): void {
    if (!def.capabilities.supportsSpectators) {
      this.sendError(ws, 'SPECTATORS_DISABLED', 'Spectators are not allowed for this game.');
      return;
    }
    ws.serializeAttachment({ playerId: null, isSpectator: true } satisfies WsAttachment);
    const sockets = this.ctx.getWebSockets();
    const spectatorCount = countSpectators(sockets);
    sendJson(ws, {
      type: 'WELCOME',
      playerId: null,
      seatToken: null,
      isHost: false,
      isSpectator: true,
      room: toProjectedSnapshot(room, def, 'spectator', spectatorCount),
    });
    broadcastRoomSyncMessage(sockets, room, def, { exclude: ws, spectatorCount });
  }

  private handleEmote(
    ws: WebSocket,
    senderId: string,
    emoteId: Extract<GenericClientWsMessage, { type: 'SEND_EMOTE' }>['emoteId'],
    nowMs: number,
  ): void {
    if (!allowEmote(this.emoteHistory, senderId, nowMs)) {
      this.sendError(ws, 'RATE_LIMITED', 'Emote rate limit exceeded.');
      return;
    }
    const encoded = JSON.stringify({ type: 'EMOTE_BROADCAST', playerId: senderId, emoteId });
    sendEncodedToAll(this.ctx.getWebSockets(), encoded);
  }

  private async handleDispatchCommand(
    ws: WebSocket,
    room: RoomInternalState,
    def: AnyGameDefinition,
    senderId: string,
    msg: Extract<GenericClientWsMessage, { type: 'DISPATCH_COMMAND' }>,
    nowMs: number,
  ): Promise<void> {
    const res = dispatchPlayerCommand(room, def, senderId, msg.command, nowMs);
    if (!res.ok) {
      sendJson(ws, { type: 'COMMAND_REJECTED', error: res.message, clientSeq: msg.clientSeq });
      return;
    }
    this.room = res.room;
    const finished = res.room.status === 'finished';
    this.persistRoom(nowMs, finished);
    broadcastEventsMessage(this.ctx.getWebSockets(), res.events, res.gameState, res.room, def);
    if (finished) broadcastRoomSyncMessage(this.ctx.getWebSockets(), res.room, def);
    await this.scheduleNextAlarm();
  }

  private async handleRoomMutation(
    ws: WebSocket,
    room: RoomInternalState,
    def: AnyGameDefinition,
    senderId: string,
    msg: Exclude<GenericClientWsMessage, { type: 'JOIN_ROOM' | 'SEND_EMOTE' | 'DISPATCH_COMMAND' }>,
    nowMs: number,
  ): Promise<void> {
    const res =
      msg.type === 'START_GAME'
        ? startGame(room, def, senderId, nowMs)
        : this.applySimpleMutation(room, def, senderId, msg, nowMs);
    if (!res.ok) {
      this.sendError(ws, res.code, res.message);
      return;
    }
    this.room = res.room;
    this.persistRoom(nowMs, true);
    if (msg.type === 'REMOVE_SEAT') this.disconnectRemovedSeat(msg.playerId);

    const nextDef = this.registry.require(res.room.gameId);
    const sockets = this.ctx.getWebSockets();
    broadcastRoomSyncMessage(sockets, res.room, nextDef);
    if ('events' in res && Array.isArray(res.events) && res.room.gameState !== null) {
      broadcastEventsMessage(sockets, res.events, res.room.gameState, res.room, nextDef);
    }
    await this.scheduleNextAlarm();
  }

  private applySimpleMutation(
    room: RoomInternalState,
    def: AnyGameDefinition,
    senderId: string,
    msg: Exclude<
      GenericClientWsMessage,
      { type: 'JOIN_ROOM' | 'SEND_EMOTE' | 'DISPATCH_COMMAND' | 'START_GAME' }
    >,
    nowMs: number,
  ) {
    switch (msg.type) {
      case 'UPDATE_SEAT':
        return updateSeat(room, senderId, msg, nowMs);
      case 'UPDATE_ROOM_CONFIG':
        return updateRoomConfig(room, def, senderId, msg, nowMs);
      case 'SWITCH_GAME': {
        const targetDef = this.registry.get(msg.gameId);
        if (!targetDef) {
          return {
            ok: false as const,
            code: 'UNKNOWN_GAME',
            message: `Unknown gameId "${msg.gameId}".`,
          };
        }
        return switchRoomGame(room, targetDef, senderId, msg.gameConfig, nowMs);
      }
      case 'ADD_BOT':
        return addBotSeat(room, def, senderId, msg.personality, nowMs);
      case 'REMOVE_SEAT':
        return removeSeat(room, senderId, msg.playerId, nowMs);
      case 'RESUME_CONTROL':
        return resumeControl(room, def, senderId, nowMs);
      case 'EXTEND_TURN_TIMER':
        return extendTurnTimer(room, def, senderId, nowMs);
      case 'REMATCH':
        return rematchRoom(room, senderId, nowMs);
    }
  }

  private persistRoom(nowMs: number, force = true): void {
    if (!this.room) return;
    if (!force) {
      this.dirtyCommands += 1;
      if (this.dirtyCommands < SQLITE_CHECKPOINT_INTERVAL) return;
    }
    this.ctx.storage.sql.exec(
      'INSERT INTO room_state (id, payload, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at',
      JSON.stringify(this.room),
      nowMs,
    );
    this.dirtyCommands = 0;
  }

  private purgeRoom(): void {
    this.ctx.storage.sql.exec('DELETE FROM room_state WHERE id = 1');
    this.room = null;
    this.dirtyCommands = 0;
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, 'Room expired due to inactivity');
      } catch {
        // Ignore already-closed sockets
      }
    }
  }

  private async scheduleNextAlarm(): Promise<void> {
    const nextMs = this.room
      ? computeNextAlarmMs(this.room, this.registry.require(this.room.gameId))
      : null;
    if (nextMs === null) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(nextMs);
  }

  private disconnectRemovedSeat(playerId: string): void {
    for (const sock of this.ctx.getWebSockets()) {
      if (getWsAttachment(sock).playerId !== playerId) continue;
      this.sendError(sock, 'REMOVED_FROM_ROOM', 'You were removed by the host.');
      try {
        sock.close(4001, 'Removed by host');
      } catch {
        // Ignore already-closed socket
      }
    }
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    sendJson(ws, { type: 'ERROR', code, message });
  }
}
