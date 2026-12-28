import {
  type GenericClientWsMessage,
  type GenericRoomPreview,
  GenericRoomPreviewSchema,
  type GenericRoomSnapshot,
  type GenericServerWsMessage,
  GenericServerWsMessageSchema,
} from '@bil/game-core';
import {
  type RoomConnectionStatus,
  readStoredJson,
  removeStoredKey,
  writeStoredJson,
} from '@bil/shared';

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 8000] as const;

/** Options for creating a new online multiplayer room via HTTP. */
export interface CreateRoomOptions {
  gameId?: string;
  name: string;
  avatar?: string;
  color?: string;
  turnTimerSeconds?: number;
  gameConfig?: unknown;
}

/** Options for joining an existing online multiplayer room over WebSocket. */
export interface JoinRoomOptions {
  name: string;
  avatar?: string;
  color?: string;
  seatToken?: string;
  asSpectator?: boolean;
}

/** Response returned by POST /api/rooms when creating a multiplayer room. */
export interface CreateRoomResult {
  roomCode: string;
  playerId: string;
  seatToken: string;
}

/** Lifecycle and message callbacks emitted by RemoteGameSession. */
export interface RemoteSessionCallbacks {
  onStatusChange?: (status: RoomConnectionStatus) => void;
  onWelcome?: (msg: Extract<GenericServerWsMessage, { type: 'WELCOME' }>) => void;
  onRoomSync?: (room: GenericRoomSnapshot) => void;
  onEventsBroadcast?: (msg: Extract<GenericServerWsMessage, { type: 'EVENTS_BROADCAST' }>) => void;
  onEmote?: (msg: Extract<GenericServerWsMessage, { type: 'EMOTE_BROADCAST' }>) => void;
  onCommandRejected?: (msg: Extract<GenericServerWsMessage, { type: 'COMMAND_REJECTED' }>) => void;
  onError?: (message: string, code?: string) => void;
}

interface StoredSeatCredentials {
  seatToken: string;
  playerId: string;
}

function getBaseUrl(): string {
  const envUrl = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_MULTIPLAYER_URL;
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'http://localhost:8787';
}

function getSeatStorageKey(roomCode: string): string {
  return `bil_online_seat_${roomCode.toUpperCase()}`;
}

function loadStoredSeat(roomCode: string): StoredSeatCredentials | null {
  const parsed = readStoredJson<Partial<StoredSeatCredentials>>(getSeatStorageKey(roomCode));
  if (parsed && typeof parsed.seatToken === 'string' && typeof parsed.playerId === 'string') {
    return { seatToken: parsed.seatToken, playerId: parsed.playerId };
  }
  return null;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) {
    throw new Error(body?.error || `Request failed (${res.status})`);
  }
  return body as T;
}

/** HTTP + WebSocket client for Cloudflare Durable Object multiplayer rooms with seat persistence and reconnect. */
export class RemoteGameSession {
  private readonly baseUrl = getBaseUrl();
  private readonly callbacks: RemoteSessionCallbacks;
  private ws: WebSocket | null = null;
  private roomCode: string | null = null;
  private joinOpts: JoinRoomOptions | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private explicitDisconnect = false;

  /** Create a RemoteGameSession with optional lifecycle and message callbacks. */
  constructor(callbacks: RemoteSessionCallbacks = {}) {
    this.callbacks = callbacks;
  }

  /** Create a new multiplayer room via POST /api/rooms and store the host seat token locally. */
  async createRoom(opts: CreateRoomOptions): Promise<CreateRoomResult> {
    const res = await fetch(`${this.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gameId: opts.gameId ?? 'monopoly',
        hostName: opts.name,
        avatar: opts.avatar,
        color: opts.color,
        turnTimerSeconds: opts.turnTimerSeconds,
        gameConfig: opts.gameConfig,
      }),
    });
    const created = await parseJsonOrThrow<CreateRoomResult>(res);
    writeStoredJson(getSeatStorageKey(created.roomCode), {
      seatToken: created.seatToken,
      playerId: created.playerId,
    });
    return created;
  }

  /** Fetch public room preview metadata via GET /api/rooms/:code. */
  async getRoomPreview(code: string): Promise<GenericRoomPreview> {
    const normalized = code.trim().toUpperCase();
    const res = await fetch(`${this.baseUrl}/api/rooms/${encodeURIComponent(normalized)}`);
    const raw = await parseJsonOrThrow<unknown>(res);
    return GenericRoomPreviewSchema.parse(raw);
  }

  /** Connect to a room WebSocket and send JOIN_ROOM (reusing any stored seatToken for F5 reconnect). */
  connect(roomCode: string, joinOpts: JoinRoomOptions): void {
    this.clearReconnectTimer();
    this.closeSocket();
    this.explicitDisconnect = false;
    this.reconnectAttempts = 0;
    this.roomCode = roomCode.trim().toUpperCase();
    this.joinOpts = joinOpts;
    this.callbacks.onStatusChange?.('connecting');
    this.openSocket();
  }

  /** Send a typed GenericClientWsMessage if the WebSocket is currently open. */
  send(msg: GenericClientWsMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  /** Cleanly close the WebSocket and cancel any pending reconnect attempts. */
  disconnect(): void {
    this.explicitDisconnect = true;
    this.clearReconnectTimer();
    this.closeSocket();
    this.roomCode = null;
    this.joinOpts = null;
    this.callbacks.onStatusChange?.('disconnected');
  }

  private openSocket(): void {
    if (!this.roomCode || !this.joinOpts) return;
    const code = this.roomCode;
    const joinOpts = this.joinOpts;
    const wsBase = this.baseUrl.replace(/^http/i, 'ws');
    const socket = new WebSocket(`${wsBase}/api/rooms/${encodeURIComponent(code)}/ws`);
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempts = 0;
      this.callbacks.onStatusChange?.('connected');
      const stored = loadStoredSeat(code);
      this.send({
        type: 'JOIN_ROOM',
        name: joinOpts.name,
        avatar: joinOpts.avatar,
        color: joinOpts.color,
        seatToken: joinOpts.seatToken ?? stored?.seatToken,
        asSpectator: joinOpts.asSpectator,
      });
    };

    socket.onmessage = (ev) => {
      if (this.ws !== socket || typeof ev.data !== 'string') return;
      this.handleRawMessage(code, ev.data);
    };

    socket.onclose = (ev) => {
      if (this.ws !== socket) return;
      this.ws = null;
      if (ev.code === 4001) {
        this.explicitDisconnect = true;
        removeStoredKey(getSeatStorageKey(code));
      }
      this.handleSocketClose();
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
      this.callbacks.onError?.('WebSocket connection error', 'WS_ERROR');
    };
  }

  private handleRawMessage(roomCode: string, raw: string): void {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return;
    }
    const parsed = GenericServerWsMessageSchema.safeParse(parsedJson);
    if (!parsed.success) return;
    this.dispatchMessage(roomCode, parsed.data);
  }

  private dispatchMessage(roomCode: string, msg: GenericServerWsMessage): void {
    switch (msg.type) {
      case 'WELCOME':
        if (msg.seatToken !== null && msg.playerId !== null) {
          writeStoredJson(getSeatStorageKey(roomCode), {
            seatToken: msg.seatToken,
            playerId: msg.playerId,
          });
        }
        this.callbacks.onWelcome?.(msg);
        break;
      case 'ROOM_SYNC':
        this.callbacks.onRoomSync?.(msg.room);
        break;
      case 'EVENTS_BROADCAST':
        this.callbacks.onEventsBroadcast?.(msg);
        break;
      case 'EMOTE_BROADCAST':
        this.callbacks.onEmote?.(msg);
        break;
      case 'COMMAND_REJECTED':
        this.callbacks.onCommandRejected?.(msg);
        break;
      case 'ERROR':
        if (msg.code === 'INVALID_SEAT_TOKEN' || msg.code === 'REMOVED_FROM_ROOM') {
          removeStoredKey(getSeatStorageKey(roomCode));
          if (msg.code === 'REMOVED_FROM_ROOM') {
            this.explicitDisconnect = true;
          }
        }
        this.callbacks.onError?.(msg.message, msg.code);
        break;
    }
  }

  private handleSocketClose(): void {
    if (this.explicitDisconnect) {
      this.callbacks.onStatusChange?.('disconnected');
      return;
    }
    const delay = RECONNECT_DELAYS_MS[this.reconnectAttempts];
    if (delay === undefined) {
      this.callbacks.onStatusChange?.('disconnected');
      this.callbacks.onError?.('Disconnected from room', 'DISCONNECTED');
      return;
    }
    this.reconnectAttempts += 1;
    this.callbacks.onStatusChange?.('reconnecting');
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocket(): void {
    if (!this.ws) return;
    const prev = this.ws;
    this.ws = null;
    prev.onopen = null;
    prev.onmessage = null;
    prev.onclose = null;
    prev.onerror = null;
    if (prev.readyState === WebSocket.OPEN || prev.readyState === WebSocket.CONNECTING) {
      prev.close();
    }
  }
}
