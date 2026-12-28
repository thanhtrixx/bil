import type { AnyGameDefinition, BaseGameEvent, GenericServerWsMessage } from '@bil/game-core';
import { type RoomInternalState, toProjectedSnapshot } from './roomTypes';

/** WebSocket hibernation attachment storing player seat identity or spectator role. */
export interface WsAttachment {
  playerId: string | null;
  isSpectator: boolean;
}

/** Read and normalize the persisted attachment on a hibernatable WebSocket. */
export function getWsAttachment(ws: WebSocket): WsAttachment {
  const raw = ws.deserializeAttachment() as Partial<WsAttachment> | null;
  return {
    playerId: raw?.playerId ?? null,
    isSpectator: raw?.isSpectator === true,
  };
}

/** Count connected spectator sockets, optionally excluding a closing socket. */
export function countSpectators(sockets: readonly WebSocket[], exclude?: WebSocket): number {
  let total = 0;
  for (const sock of sockets) {
    if (sock !== exclude && getWsAttachment(sock).isSpectator) total += 1;
  }
  return total;
}

/** Serialize and send a single server WebSocket message, ignoring closed-socket errors. */
export function sendJson(ws: WebSocket, message: GenericServerWsMessage): void {
  try {
    ws.send(JSON.stringify(message));
  } catch {
    // Ignore send failure on closing socket
  }
}

/** Send a pre-encoded JSON string to every socket except an optional excluded socket. */
export function sendEncodedToAll(
  sockets: readonly WebSocket[],
  encoded: string,
  exclude?: WebSocket,
): void {
  for (const sock of sockets) {
    if (sock === exclude) continue;
    try {
      sock.send(encoded);
    } catch {
      // Ignore send failure on closing socket
    }
  }
}

function getViewerId(ws: WebSocket): string {
  const att = getWsAttachment(ws);
  return att.isSpectator ? 'spectator' : (att.playerId ?? 'spectator');
}

/** Broadcast ROOM_SYNC using a shared payload for public games or per-viewer projection for hidden info. */
export function broadcastRoomSyncMessage(
  sockets: readonly WebSocket[],
  room: RoomInternalState,
  def: AnyGameDefinition,
  options?: { exclude?: WebSocket; spectatorCount?: number },
): void {
  const exclude = options?.exclude;
  const spectatorCount = options?.spectatorCount ?? countSpectators(sockets);
  if (!def.capabilities.hasHiddenInfo || room.gameState === null) {
    const encoded = JSON.stringify({
      type: 'ROOM_SYNC',
      room: toProjectedSnapshot(room, def, 'spectator', spectatorCount),
    } satisfies GenericServerWsMessage);
    sendEncodedToAll(sockets, encoded, exclude);
    return;
  }

  for (const sock of sockets) {
    if (sock === exclude) continue;
    sendJson(sock, {
      type: 'ROOM_SYNC',
      room: toProjectedSnapshot(room, def, getViewerId(sock), spectatorCount),
    });
  }
}

function toWireEvents(
  events: readonly BaseGameEvent[],
): Array<BaseGameEvent & Record<string, unknown>> {
  return [...events] as Array<BaseGameEvent & Record<string, unknown>>;
}

/** Broadcast EVENTS_BROADCAST once for public games or projected per viewer when hidden info is enabled. */
export function broadcastEventsMessage(
  sockets: readonly WebSocket[],
  events: readonly BaseGameEvent[],
  gameState: unknown,
  room: RoomInternalState,
  def: AnyGameDefinition,
): void {
  if (!def.capabilities.hasHiddenInfo && !def.projectEventsForPlayer) {
    const encoded = JSON.stringify({
      type: 'EVENTS_BROADCAST',
      events: toWireEvents(events),
      gameState: def.projectStateForPlayer(gameState, 'spectator'),
      turnDeadlineMs: room.turnDeadlineMs,
      timerExtendedThisTurn: room.timerExtendedThisTurn,
      version: room.version,
    } satisfies GenericServerWsMessage);
    sendEncodedToAll(sockets, encoded);
    return;
  }

  for (const sock of sockets) {
    const viewerId = getViewerId(sock);
    const projectedEvents = def.projectEventsForPlayer
      ? def.projectEventsForPlayer(events, viewerId)
      : events;
    sendJson(sock, {
      type: 'EVENTS_BROADCAST',
      events: toWireEvents(projectedEvents),
      gameState: def.projectStateForPlayer(gameState, viewerId),
      turnDeadlineMs: room.turnDeadlineMs,
      timerExtendedThisTurn: room.timerExtendedThisTurn,
      version: room.version,
    });
  }
}
