import { DEFAULT_HOUSE_RULES } from '@bil/engine';
import type { GenericRoomSnapshot, GenericServerWsMessage } from '@bil/game-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RemoteGameSession } from '../remoteSession';

class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  readyState = FakeWebSocket.OPEN;
  readonly sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {}

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
  }

  emitOpen(): void {
    this.onopen?.();
  }

  emitServerMessage(msg: GenericServerWsMessage): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

function makeRoomSnapshotFixture(
  overrides: Partial<GenericRoomSnapshot> = {},
): GenericRoomSnapshot {
  return {
    roomCode: 'ABCD23',
    gameId: 'monopoly',
    status: 'lobby',
    turnTimerSeconds: 45,
    gameConfig: { mapId: 'international', houseRules: DEFAULT_HOUSE_RULES },
    seats: [
      {
        seatIndex: 0,
        playerId: 'p1',
        name: 'Host',
        avatar: 'car',
        color: '#ef4444',
        isBot: false,
        connected: true,
        isHost: true,
        afkConsecutiveTurns: 0,
        botTakeover: false,
      },
    ],
    spectatorCount: 0,
    gameState: null,
    turnDeadlineMs: null,
    timerExtendedThisTurn: false,
    version: 1,
    ...overrides,
  };
}

function installBrowserGlobals(entries: Map<string, string>, sockets: FakeWebSocket[]) {
  const localStorageStub = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
    clear: () => {
      entries.clear();
    },
    key: (index: number) => Array.from(entries.keys())[index] ?? null,
    get length() {
      return entries.size;
    },
  };

  class RecordingSocket extends FakeWebSocket {
    constructor(url: string) {
      super(url);
      sockets.push(this);
    }
  }

  vi.stubGlobal('window', {
    localStorage: localStorageStub,
    location: { origin: 'http://localhost:5173', hostname: 'localhost' },
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal('WebSocket', RecordingSocket);
}

describe('RemoteGameSession', () => {
  let entries: Map<string, string>;
  let sockets: FakeWebSocket[];

  beforeEach(() => {
    entries = new Map();
    sockets = [];
    installBrowserGlobals(entries, sockets);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('POSTs generic create-room payload and stores host credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ roomCode: 'ABCD23', playerId: 'p1', seatToken: 'tok-host' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const session = new RemoteGameSession();
    const created = await session.createRoom({
      name: 'Alice',
      avatar: 'ship',
      color: '#3b82f6',
      turnTimerSeconds: 60,
      gameConfig: { mapId: 'international' },
    });

    expect(created).toEqual({ roomCode: 'ABCD23', playerId: 'p1', seatToken: 'tok-host' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:8787/api/rooms');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      gameId: 'monopoly',
      hostName: 'Alice',
      avatar: 'ship',
      color: '#3b82f6',
      turnTimerSeconds: 60,
      gameConfig: { mapId: 'international' },
    });
    expect(JSON.parse(entries.get('bil_online_seat_ABCD23') ?? 'null')).toEqual({
      seatToken: 'tok-host',
      playerId: 'p1',
    });
  });

  it('validates room preview responses with GenericRoomPreviewSchema', async () => {
    const validPreview = {
      roomCode: 'ABCD23',
      gameId: 'monopoly',
      status: 'lobby',
      seatCount: 2,
      maxSeats: 6,
      playerNames: ['Alice', 'Bob'],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => validPreview })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ roomCode: 'bad' }) });
    vi.stubGlobal('fetch', fetchMock);

    const session = new RemoteGameSession();
    expect(await session.getRoomPreview(' abcd23 ')).toEqual(validPreview);
    await expect(session.getRoomPreview('ABCD23')).rejects.toThrow();
  });

  it('sends JOIN_ROOM with avatar and seatToken and persists seated WELCOME credentials', () => {
    const onWelcome = vi.fn();
    const session = new RemoteGameSession({ onWelcome });

    session.connect('abcd23', {
      name: 'Alice',
      avatar: 'car',
      color: '#ef4444',
      seatToken: 'tok-join',
    });
    const ws = sockets[0]!;
    ws.emitOpen();

    expect(JSON.parse(ws.sent[0]!)).toEqual({
      type: 'JOIN_ROOM',
      name: 'Alice',
      avatar: 'car',
      color: '#ef4444',
      seatToken: 'tok-join',
    });

    ws.emitServerMessage({
      type: 'WELCOME',
      playerId: 'p1',
      seatToken: 'tok-welcome',
      isHost: true,
      isSpectator: false,
      room: makeRoomSnapshotFixture(),
    });

    expect(JSON.parse(entries.get('bil_online_seat_ABCD23') ?? 'null')).toEqual({
      seatToken: 'tok-welcome',
      playerId: 'p1',
    });
    expect(onWelcome).toHaveBeenCalledTimes(1);
    session.disconnect();
  });

  it('does not persist credentials for spectator WELCOME messages', () => {
    const onWelcome = vi.fn();
    const session = new RemoteGameSession({ onWelcome });

    session.connect('ABCD23', { name: 'Watcher', asSpectator: true });
    const ws = sockets[0]!;
    ws.emitOpen();

    expect(JSON.parse(ws.sent[0]!)).toEqual({
      type: 'JOIN_ROOM',
      name: 'Watcher',
      asSpectator: true,
    });

    ws.emitServerMessage({
      type: 'WELCOME',
      playerId: null,
      seatToken: null,
      isHost: false,
      isSpectator: true,
      room: makeRoomSnapshotFixture({ spectatorCount: 1 }),
    });

    expect(entries.has('bil_online_seat_ABCD23')).toBe(false);
    expect(onWelcome).toHaveBeenCalledWith(
      expect.objectContaining({ playerId: null, seatToken: null, isSpectator: true }),
    );
    session.disconnect();
  });
});
