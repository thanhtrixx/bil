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
import { createInitialRoom } from '../_internal/lobbyLogic';
import { migrateRoomState, ROOM_SCHEMA_VERSION } from '../_internal/roomTypes';
import { GameRoomDO } from '../GameRoomDO';
import worker from '../index';

function createLegacyStorage(initialPayload: string) {
  let payload: string | null = initialPayload;
  let writes = 0;
  return {
    getWrites: () => writes,
    getPayload: () => payload,
    sql: {
      exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]) {
        const normalized = query.trim().toUpperCase();
        if (normalized.startsWith('INSERT INTO ROOM_STATE')) {
          writes += 1;
          payload = String(bindings[0]);
        }
        return {
          toArray: (): T[] =>
            normalized.startsWith('SELECT PAYLOAD FROM ROOM_STATE') && payload
              ? ([{ payload }] as T[])
              : [],
        };
      },
    },
    setAlarm: async () => {},
    deleteAlarm: async () => {},
  };
}

describe('deploy readiness', () => {
  it('returns version metadata from GET /api/health', async () => {
    const req = new Request('https://bil.example/api/health');
    const env = {
      APP_ENV: 'staging',
      APP_VERSION: '0.1.0',
      COMMIT_SHA: 'abc1234',
      GAME_ROOM: {} as Env['GAME_ROOM'],
    } as unknown as Env;
    const res = await worker.fetch!(
      req as unknown as Parameters<NonNullable<typeof worker.fetch>>[0],
      env,
      {} as ExecutionContext,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      service: 'bil-multiplayer',
      env: 'staging',
      version: '0.1.0',
      commitSha: 'abc1234',
    });
  });

  it('migrates legacy v0 room payloads forward without altering sync version', () => {
    const created = createInitialRoom(
      'MIG234',
      { gameId: 'monopoly', hostName: 'Alice' },
      DEFAULT_GAME_REGISTRY.require('monopoly'),
      1_000,
    );
    if (!created.ok) throw new Error('expected ok');
    expect(created.room.schemaVersion).toBe(ROOM_SCHEMA_VERSION);

    const { schemaVersion: _dropped, ...legacy } = created.room;
    const upgraded = migrateRoomState({ ...legacy, version: 7 });
    expect(upgraded.migrated).toBe(true);
    expect(upgraded.room.schemaVersion).toBe(ROOM_SCHEMA_VERSION);
    expect(upgraded.room.version).toBe(7);

    const unchanged = migrateRoomState(upgraded.room);
    expect(unchanged.migrated).toBe(false);

    const future = migrateRoomState({ ...upgraded.room, schemaVersion: ROOM_SCHEMA_VERSION + 1 });
    expect(future.migrated).toBe(false);
    expect(future.room.schemaVersion).toBe(ROOM_SCHEMA_VERSION + 1);

    expect(() => migrateRoomState('invalid')).toThrow('Invalid persisted room state payload.');
  });

  it('auto-migrates and persists legacy SQLite room rows on GameRoomDO restore', async () => {
    const created = createInitialRoom(
      'OLD234',
      { gameId: 'monopoly', hostName: 'Alice' },
      DEFAULT_GAME_REGISTRY.require('monopoly'),
      2_000,
    );
    if (!created.ok) throw new Error('expected ok');
    const { schemaVersion: _dropped, ...legacy } = created.room;
    const storage = createLegacyStorage(JSON.stringify(legacy));
    const ctx = {
      storage,
      blockConcurrencyWhile: (fn: () => Promise<void>) => fn(),
      acceptWebSocket: () => {},
      getWebSockets: () => [],
    } as unknown as DurableObjectState;

    new GameRoomDO(ctx, {} as Env);
    await Promise.resolve();
    expect(storage.getWrites()).toBe(1);
    const persisted = JSON.parse(storage.getPayload()!) as { schemaVersion?: number };
    expect(persisted.schemaVersion).toBe(ROOM_SCHEMA_VERSION);
  });
});
