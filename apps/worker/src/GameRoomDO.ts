import { DurableObject } from 'cloudflare:workers';
import {
  type ClientWsMessage,
  ClientWsMessageSchema,
  chooseBotCommand,
  type DomainEvent,
  type GameState,
  getActingPlayerId,
  redactStateForClient,
  type ServerWsMessage,
} from '@bil/engine';
import {
  addBotSeat,
  createInitialRoom,
  joinRoom,
  rematchRoom,
  removeSeat,
  setSeatConnected,
  updateRoomConfig,
  updateSeat,
} from './_internal/lobbyLogic';
import {
  allowEmote,
  applyAutomatedCommand,
  dispatchPlayerCommand,
  extendTurnTimer,
  resumeControl,
  startGame,
} from './_internal/matchLogic';
import {
  BOT_TURN_DELAY_MS,
  type CreateRoomBody,
  IDLE_TIMEOUT_MS,
  type RoomInternalState,
  type RoomPreview,
  toRedactedSnapshot,
  toRoomPreview,
} from './_internal/roomTypes';
import { chooseTimeoutCommand } from './_internal/timeoutAction';

interface WsAttachment {
  playerId: string | null;
}

/** Authoritative multiplayer Monopoly room Durable Object with SQLite persistence and WebSocket hibernation. */
export class GameRoomDO extends DurableObject<Env> {
  private room: RoomInternalState | null = null;
  private emoteHistory = new Map<string, number[]>();

  /** Restore persisted room state from Durable Object SQLite storage before handling requests. */
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS room_state (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, updated_at INTEGER NOT NULL)',
      );
      const rows = this.ctx.storage.sql
        .exec<{ payload: string }>('SELECT payload FROM room_state WHERE id = 1')
        .toArray();
      if (rows[0]?.payload) {
        this.room = JSON.parse(rows[0].payload) as RoomInternalState;
      }
    });
  }

  /** Initialize a new room via Worker RPC and persist it to SQLite. */
  async createRoom(
    roomCode: string,
    options: CreateRoomBody,
  ): Promise<{ roomCode: string; playerId: string; seatToken: string }> {
    const nowMs = Date.now();
    const { room, hostPlayerId, hostSeatToken } = createInitialRoom(roomCode, options, nowMs);
    this.room = room;
    this.persistRoom(nowMs);
    await this.scheduleNextAlarm();
    return { roomCode, playerId: hostPlayerId, seatToken: hostSeatToken };
  }

  /** Return a public room preview via Worker RPC, or null if the room does not exist. */
  async getPreview(): Promise<RoomPreview | null> {
    return this.room ? toRoomPreview(this.room) : null;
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
    server.serializeAttachment({ playerId: null } satisfies WsAttachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Process incoming hibernatable WebSocket messages validated against ClientWsMessageSchema. */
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

  /** Mark disconnected seats when a hibernatable WebSocket closes. */
  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  /** Mark disconnected seats when a hibernatable WebSocket errors. */
  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  /** Execute bot auto-turns, human turn timeouts, AFK botTakeover, and 2-hour idle cleanup. */
  override async alarm(): Promise<void> {
    if (!this.room) return;
    const nowMs = Date.now();

    if (this.room.status === 'playing' && this.room.gameState) {
      await this.handlePlayingAlarm(this.room, this.room.gameState, nowMs);
      return;
    }

    if (nowMs - this.room.lastActivityMs >= IDLE_TIMEOUT_MS) {
      this.purgeRoom();
      return;
    }
    await this.scheduleNextAlarm();
  }

  private async handlePlayingAlarm(
    room: RoomInternalState,
    gameState: GameState,
    nowMs: number,
  ): Promise<void> {
    const target = this.getActingSeat(room, gameState);
    if (!target) return;

    const { actingId, seat } = target;
    const isBot = seat.isBot || seat.botTakeover;
    if (!isBot && (room.turnDeadlineMs === null || nowMs < room.turnDeadlineMs)) {
      await this.scheduleNextAlarm();
      return;
    }

    const cmd = isBot
      ? chooseBotCommand(gameState, actingId)
      : chooseTimeoutCommand(gameState, actingId);
    if (!cmd) return;

    const res = applyAutomatedCommand(room, actingId, cmd, !isBot, nowMs);
    if (!res.ok) return;

    this.room = res.room;
    this.persistRoom(nowMs);
    this.broadcastEvents(res.events, res.gameState, res.room);
    if (res.takeoverTriggered || res.room.status === 'finished') {
      this.broadcastRoomSync(res.room);
    }
    await this.scheduleNextAlarm();
  }

  private getActingSeat(room: RoomInternalState, gameState: GameState) {
    const actingId = getActingPlayerId(gameState);
    if (!actingId) return null;
    const seat = room.seats.find((s) => s.playerId === actingId);
    return seat ? { actingId, seat } : null;
  }

  private async handleDisconnect(ws: WebSocket): Promise<void> {
    if (!this.room) return;
    const playerId = this.getAttachmentPlayerId(ws);
    if (!playerId) return;

    const stillOpen = this.ctx
      .getWebSockets()
      .some((sock) => sock !== ws && this.getAttachmentPlayerId(sock) === playerId);
    if (stillOpen) return;

    const nowMs = Date.now();
    this.room = setSeatConnected(this.room, playerId, false, nowMs);
    this.persistRoom(nowMs);
    this.broadcastRoomSync(this.room);
  }

  private parseClientMessage(raw: string | ArrayBuffer): ClientWsMessage | null {
    try {
      const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
      const json: unknown = JSON.parse(text);
      const res = ClientWsMessageSchema.safeParse(json);
      return res.success ? res.data : null;
    } catch {
      return null;
    }
  }

  private async routeClientMessage(ws: WebSocket, msg: ClientWsMessage): Promise<void> {
    const room = this.room!;
    const nowMs = Date.now();

    if (msg.type === 'JOIN_ROOM') {
      await this.handleJoin(ws, room, msg, nowMs);
      return;
    }

    const senderId = this.getAttachmentPlayerId(ws);
    if (!senderId) {
      this.sendError(ws, 'UNAUTHENTICATED', 'Send JOIN_ROOM before other messages.');
      return;
    }

    if (msg.type === 'SEND_EMOTE') {
      this.handleEmote(ws, senderId, msg.emoteId, nowMs);
      return;
    }
    if (msg.type === 'DISPATCH_COMMAND') {
      await this.handleDispatchCommand(ws, room, senderId, msg, nowMs);
      return;
    }
    await this.handleRoomMutation(ws, room, senderId, msg, nowMs);
  }

  private async handleJoin(
    ws: WebSocket,
    room: RoomInternalState,
    msg: Extract<ClientWsMessage, { type: 'JOIN_ROOM' }>,
    nowMs: number,
  ): Promise<void> {
    const res = joinRoom(room, msg, nowMs);
    if (!res.ok) {
      this.sendError(ws, res.code, res.message);
      return;
    }

    this.room = res.room;
    ws.serializeAttachment({ playerId: res.playerId } satisfies WsAttachment);
    this.persistRoom(nowMs);
    this.sendTo(ws, {
      type: 'WELCOME',
      playerId: res.playerId,
      seatToken: res.seatToken,
      isHost: res.isHost,
      room: toRedactedSnapshot(res.room),
    });
    this.broadcastRoomSync(res.room, ws);
    await this.scheduleNextAlarm();
  }

  private handleEmote(
    ws: WebSocket,
    senderId: string,
    emoteId: Extract<ClientWsMessage, { type: 'SEND_EMOTE' }>['emoteId'],
    nowMs: number,
  ): void {
    if (!allowEmote(this.emoteHistory, senderId, nowMs)) {
      this.sendError(ws, 'RATE_LIMITED', 'Emote rate limit exceeded.');
      return;
    }
    this.broadcast({ type: 'EMOTE_BROADCAST', playerId: senderId, emoteId });
  }

  private async handleDispatchCommand(
    ws: WebSocket,
    room: RoomInternalState,
    senderId: string,
    msg: Extract<ClientWsMessage, { type: 'DISPATCH_COMMAND' }>,
    nowMs: number,
  ): Promise<void> {
    const res = dispatchPlayerCommand(room, senderId, msg.command, nowMs);
    if (!res.ok) {
      this.sendTo(ws, {
        type: 'COMMAND_REJECTED',
        error: res.message,
        clientSeq: msg.clientSeq,
      });
      return;
    }

    this.room = res.room;
    this.persistRoom(nowMs);
    this.broadcastEvents(res.events, res.gameState, res.room);
    if (res.room.status === 'finished') {
      this.broadcastRoomSync(res.room);
    }
    await this.scheduleNextAlarm();
  }

  private async handleRoomMutation(
    ws: WebSocket,
    room: RoomInternalState,
    senderId: string,
    msg: Exclude<ClientWsMessage, { type: 'JOIN_ROOM' | 'SEND_EMOTE' | 'DISPATCH_COMMAND' }>,
    nowMs: number,
  ): Promise<void> {
    const res =
      msg.type === 'START_GAME'
        ? startGame(room, senderId, nowMs)
        : this.applySimpleMutation(room, senderId, msg, nowMs);

    if (!res.ok) {
      this.sendError(ws, res.code, res.message);
      return;
    }

    this.room = res.room;
    this.persistRoom(nowMs);
    if (msg.type === 'REMOVE_SEAT') {
      this.disconnectRemovedSeat(msg.playerId);
    }
    this.broadcastRoomSync(res.room);
    if ('events' in res && Array.isArray(res.events) && res.room.gameState) {
      this.broadcastEvents(res.events, res.room.gameState, res.room);
    }
    await this.scheduleNextAlarm();
  }

  private applySimpleMutation(
    room: RoomInternalState,
    senderId: string,
    msg: Exclude<
      ClientWsMessage,
      { type: 'JOIN_ROOM' | 'SEND_EMOTE' | 'DISPATCH_COMMAND' | 'START_GAME' }
    >,
    nowMs: number,
  ) {
    switch (msg.type) {
      case 'UPDATE_SEAT':
        return updateSeat(room, senderId, msg, nowMs);
      case 'UPDATE_ROOM_CONFIG':
        return updateRoomConfig(room, senderId, msg, nowMs);
      case 'ADD_BOT':
        return addBotSeat(room, senderId, msg.personality, nowMs);
      case 'REMOVE_SEAT':
        return removeSeat(room, senderId, msg.playerId, nowMs);
      case 'RESUME_CONTROL':
        return resumeControl(room, senderId, nowMs);
      case 'EXTEND_TURN_TIMER':
        return extendTurnTimer(room, senderId, nowMs);
      case 'REMATCH':
        return rematchRoom(room, senderId, nowMs);
    }
  }

  private persistRoom(nowMs: number): void {
    if (!this.room) return;
    this.ctx.storage.sql.exec(
      'INSERT INTO room_state (id, payload, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at',
      JSON.stringify(this.room),
      nowMs,
    );
  }

  private purgeRoom(): void {
    this.ctx.storage.sql.exec('DELETE FROM room_state WHERE id = 1');
    this.room = null;
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, 'Room expired due to inactivity');
      } catch {
        // Ignore already-closed sockets
      }
    }
  }

  private async scheduleNextAlarm(): Promise<void> {
    const nextMs = this.room ? this.computeNextAlarmMs(this.room) : null;
    if (nextMs === null) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(nextMs);
  }

  private computeNextAlarmMs(room: RoomInternalState): number | null {
    if (room.status === 'playing' && room.gameState) {
      const target = this.getActingSeat(room, room.gameState);
      if (target && (target.seat.isBot || target.seat.botTakeover)) {
        return Date.now() + BOT_TURN_DELAY_MS;
      }
      if (room.turnDeadlineMs !== null) {
        return room.turnDeadlineMs;
      }
    }
    return room.lastActivityMs + IDLE_TIMEOUT_MS;
  }

  private disconnectRemovedSeat(playerId: string): void {
    for (const sock of this.ctx.getWebSockets()) {
      if (this.getAttachmentPlayerId(sock) !== playerId) continue;
      this.sendError(sock, 'REMOVED_FROM_ROOM', 'You were removed by the host.');
      try {
        sock.close(4001, 'Removed by host');
      } catch {
        // Ignore already-closed socket
      }
    }
  }

  private getAttachmentPlayerId(ws: WebSocket): string | null {
    const att = ws.deserializeAttachment() as WsAttachment | null;
    return att?.playerId ?? null;
  }

  private sendTo(ws: WebSocket, message: ServerWsMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // Ignore send failure on closing socket
    }
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    this.sendTo(ws, { type: 'ERROR', code, message });
  }

  private broadcast(message: ServerWsMessage, exclude?: WebSocket): void {
    const encoded = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude) continue;
      try {
        ws.send(encoded);
      } catch {
        // Ignore send failure on closing socket
      }
    }
  }

  private broadcastRoomSync(room: RoomInternalState, exclude?: WebSocket): void {
    this.broadcast({ type: 'ROOM_SYNC', room: toRedactedSnapshot(room) }, exclude);
  }

  private broadcastEvents(
    events: readonly DomainEvent[],
    gameState: GameState,
    room: RoomInternalState,
  ): void {
    this.broadcast({
      type: 'EVENTS_BROADCAST',
      events: [...events],
      gameState: redactStateForClient(gameState),
      turnDeadlineMs: room.turnDeadlineMs,
      timerExtendedThisTurn: room.timerExtendedThisTurn,
      version: room.version,
    });
  }
}
