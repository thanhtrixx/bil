import { GenericCreateRoomBodySchema, RoomCodeSchema } from '@bil/game-core';
import { DEFAULT_GAME_REGISTRY } from './_internal/gameRegistry';
import { generateRoomCode } from './_internal/roomTypes';
import { GameRoomDO } from './GameRoomDO';

export { GameRoomDO };

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Upgrade',
};

function getRoomStub(env: Env, code: string): DurableObjectStub<GameRoomDO> {
  const ns = env.GAME_ROOM as unknown as DurableObjectNamespace<GameRoomDO>;
  return ns.getByName(code);
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

const MAX_BODY_BYTES = 8192;

async function parseOptionalRoomBody(
  request: Request,
): Promise<{ status: 413 } | ReturnType<typeof GenericCreateRoomBodySchema.safeParse> | null> {
  const lenHeader = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(lenHeader) && lenHeader > MAX_BODY_BYTES) {
    return { status: 413 };
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return { status: 413 };
  }
  if (!raw.trim()) {
    return GenericCreateRoomBodySchema.safeParse({});
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return GenericCreateRoomBodySchema.safeParse(parsed);
  } catch {
    return null;
  }
}

async function handleCreateRoom(request: Request, env: Env): Promise<Response> {
  const parsed = await parseOptionalRoomBody(request);
  if (parsed && 'status' in parsed) {
    return jsonResponse({ error: 'Request payload too large.' }, 413);
  }
  if (!parsed?.success) {
    return jsonResponse({ error: 'Invalid room creation payload.' }, 400);
  }
  if (!DEFAULT_GAME_REGISTRY.has(parsed.data.gameId)) {
    return jsonResponse({ error: 'Unknown gameId.' }, 400);
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRoomCode();
    const stub = getRoomStub(env, code);
    const existing = await stub.getPreview();
    if (existing) continue;

    const created = await stub.createRoom(code, parsed.data);
    if (!created.ok) {
      return jsonResponse({ error: created.message }, 400);
    }
    return jsonResponse(
      { roomCode: created.roomCode, playerId: created.playerId, seatToken: created.seatToken },
      201,
    );
  }

  return jsonResponse({ error: 'Failed to allocate unique room code.' }, 503);
}

async function handleGetRoom(code: string, env: Env): Promise<Response> {
  const valid = RoomCodeSchema.safeParse(code.toUpperCase());
  if (!valid.success) {
    return jsonResponse({ error: 'Invalid room code.' }, 400);
  }

  const stub = getRoomStub(env, valid.data);
  const preview = await stub.getPreview();
  if (!preview) {
    return jsonResponse({ error: 'Room not found.' }, 404);
  }
  return jsonResponse(preview, 200);
}

async function handleRoomWebSocket(request: Request, code: string, env: Env): Promise<Response> {
  const valid = RoomCodeSchema.safeParse(code.toUpperCase());
  if (!valid.success) {
    return jsonResponse({ error: 'Invalid room code.' }, 400);
  }
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return jsonResponse({ error: 'Expected Upgrade: websocket.' }, 426);
  }

  const stub = getRoomStub(env, valid.data);
  return stub.fetch(request);
}

function handleHealth(env: Env): Response {
  return jsonResponse(
    {
      ok: true,
      service: 'bil-multiplayer',
      env: env.APP_ENV || 'unknown',
      version: env.APP_VERSION || '0.0.0',
      commitSha: env.COMMIT_SHA || 'local',
    },
    200,
  );
}

/** Cloudflare Worker HTTP & WebSocket entrypoint for BIL multiplayer rooms. */
const worker: ExportedHandler<Env> = {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'GET' && path === '/api/health') {
      return handleHealth(env);
    }
    if (request.method === 'POST' && path === '/api/rooms') {
      return handleCreateRoom(request, env);
    }

    const wsMatch = /^\/api\/rooms\/([^/]+)\/ws$/.exec(path);
    if (request.method === 'GET' && wsMatch?.[1]) {
      return handleRoomWebSocket(request, wsMatch[1], env);
    }

    const roomMatch = /^\/api\/rooms\/([^/]+)$/.exec(path);
    if (request.method === 'GET' && roomMatch?.[1]) {
      return handleGetRoom(roomMatch[1], env);
    }

    return jsonResponse({ error: 'Not found.' }, 404);
  },
};

export default worker;
