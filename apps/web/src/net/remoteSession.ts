import {
  type ClientWsMessage,
  type MapId,
  type RoomSnapshot,
  type ServerWsMessage,
  ServerWsMessageSchema,
  type TokenKind,
} from '@bil/engine';
import type { RoomConnectionStatus } from '@bil/shared';

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 8000] as const;

/** Options for creating a new online multiplayer room via HTTP. */
export interface CreateRoomOptions {
  name: string;
  token?: TokenKind;
  color?: string;
  mapId?: MapId;
  turnTimerSeconds?: number;
}

/** Options for joining an existing online multiplayer room over WebSocket. */
export interface JoinRoomOptions {
  name: string;
  token?: TokenKind;
  color?: string;
  seatToken?: string;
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
  onWelcome?: (msg: Extract<ServerWsMessage, { type: 'WELCOME' }>) => void;
  onRoomSync?: (room: RoomSnapshot) => void;
  onEventsBroadcast?: (msg: Extract<ServerWsMessage, { type: 'EVENTS_BROADCAST' }>) => void;
  onEmote?: (msg: Extract<ServerWsMessage, { type: 'EMOTE_BROADCAST' }>) => void;
  onCommandRejected?: (msg: Extract<ServerWsMessage, { type: 'COMMAND_REJECTED' }>) => void;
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
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return null;
    const raw = window.localStorage.getItem(getSeatStorageKey(roomCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSeatCredentials> | null;
    if (parsed && typeof parsed.seatToken === 'string' && typeof parsed.playerId === 'string') {
      return { seatToken: parsed.seatToken, playerId: parsed.playerId };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveStoredSeat(roomCode: string, creds: StoredSeatCredentials): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.setItem(getSeatStorageKey(roomCode), JSON.stringify(creds));
  } catch {
    // Ignore storage errors
  }
}

function clearStoredSeat(roomCode: string): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.removeItem(getSeatStorageKey(roomCode));
  } catch {
    // Ignore storage errors
  }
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

  constructor(callbacks: RemoteSessionCallbacks = {}) {
    this.callbacks = callbacks;
  }

  /** Create a new multiplayer room via POST /api/rooms and store the host seat token locally. */
  async createRoom(opts: CreateRoomOptions): Promise<CreateRoomResult> {
    const res = await fetch(`${this.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostName: opts.name,
        token: opts.token,
        color: opts.color,
        mapId: opts.mapId,
        turnTimerSeconds: opts.turnTimerSeconds,
      }),
    });
    const created = await parseJsonOrThrow<CreateRoomResult>(res);
    saveStoredSeat(created.roomCode, {
      seatToken: created.seatToken,
      playerId: created.playerId,
    });
    return created;
  }

  /** Fetch public room preview metadata via GET /api/rooms/:code. */
  async getRoomPreview(code: string): Promise<RoomSnapshot> {
    const normalized = code.trim().toUpperCase();
    const res = await fetch(`${this.baseUrl}/api/rooms/${encodeURIComponent(normalized)}`);
    return parseJsonOrThrow<RoomSnapshot>(res);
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

  /** Send a typed ClientWsMessage if the WebSocket is currently open. */
  send(msg: ClientWsMessage): boolean {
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
        token: joinOpts.token,
        color: joinOpts.color,
        seatToken: joinOpts.seatToken ?? stored?.seatToken,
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
        clearStoredSeat(code);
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
    const parsed = ServerWsMessageSchema.safeParse(parsedJson);
    if (!parsed.success) return;
    this.dispatchMessage(roomCode, parsed.data);
  }

  private dispatchMessage(roomCode: string, msg: ServerWsMessage): void {
    switch (msg.type) {
      case 'WELCOME':
        saveStoredSeat(roomCode, { seatToken: msg.seatToken, playerId: msg.playerId });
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
          clearStoredSeat(roomCode);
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
