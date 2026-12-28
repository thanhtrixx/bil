import type { AnyGameDefinition } from '@bil/game-core';
import { applyAutomatedCommand } from './matchLogic';
import { broadcastEventsMessage, broadcastRoomSyncMessage } from './roomBroadcast';
import { BOT_TURN_DELAY_MS, findSeat, IDLE_TIMEOUT_MS, type RoomInternalState } from './roomTypes';

/** Callbacks allowing roomAlarm helpers to commit state and persist through GameRoomDO. */
export interface AlarmHooks {
  getSockets: () => readonly WebSocket[];
  setRoom: (room: RoomInternalState) => void;
  persist: (nowMs: number, force: boolean) => void;
}

/** Compute the next Durable Object alarm timestamp for bot steps, human deadlines, or idle purge. */
export function computeNextAlarmMs(room: RoomInternalState, def: AnyGameDefinition): number {
  if (room.status === 'playing' && room.gameState !== null) {
    const isAutoAdvance = def.getTimerPolicy?.(room.gameState, room.gameConfig)?.autoAdvance;
    const hasReadyBot =
      !isAutoAdvance &&
      Boolean(def.chooseBotCommand) &&
      def.getActingPlayerIds(room.gameState).some((id) => {
        const seat = findSeat(room, id);
        return seat !== undefined && (seat.isBot || seat.botTakeover);
      });
    if (hasReadyBot) return Date.now() + BOT_TURN_DELAY_MS;
    if (room.turnDeadlineMs !== null) return room.turnDeadlineMs;
  }
  return room.lastActivityMs + IDLE_TIMEOUT_MS;
}

function tryRunBotStep(
  room: RoomInternalState,
  def: AnyGameDefinition,
  actingIds: readonly string[],
  nowMs: number,
  hooks: AlarmHooks,
): boolean {
  const botId = actingIds.find((id) => {
    const seat = findSeat(room, id);
    return seat !== undefined && (seat.isBot || seat.botTakeover);
  });
  if (!botId) return false;
  const cmd = def.chooseBotCommand?.(room.gameState, botId);
  if (!cmd) return false;

  const res = applyAutomatedCommand(room, def, botId, cmd, false, nowMs);
  if (!res.ok) return true;

  hooks.setRoom(res.room);
  const shouldFlush = res.takeoverTriggered || res.room.status === 'finished';
  hooks.persist(nowMs, shouldFlush);
  const sockets = hooks.getSockets();
  broadcastEventsMessage(sockets, res.events, res.gameState, res.room, def);
  if (shouldFlush) broadcastRoomSyncMessage(sockets, res.room, def);
  return true;
}

function tryTimeoutActor(
  curRoom: RoomInternalState,
  def: AnyGameDefinition,
  actorId: string,
  nowMs: number,
  sockets: readonly WebSocket[],
  isPenaltyTimeout: boolean,
): { room: RoomInternalState; takeoverTriggered: boolean } | null {
  if (!def.getActingPlayerIds(curRoom.gameState).includes(actorId)) return null;
  const seat = findSeat(curRoom, actorId);
  if (!seat || (isPenaltyTimeout && (seat.isBot || seat.botTakeover))) return null;
  const cmd =
    def.chooseTimeoutCommand?.(curRoom.gameState, actorId) ??
    def.chooseBotCommand?.(curRoom.gameState, actorId);
  if (!cmd) return null;

  const res = applyAutomatedCommand(curRoom, def, actorId, cmd, isPenaltyTimeout, nowMs);
  if (!res.ok) return null;
  broadcastEventsMessage(sockets, res.events, res.gameState, res.room, def);
  return { room: res.room, takeoverTriggered: res.takeoverTriggered };
}

function runTimeoutBatch(
  room: RoomInternalState,
  def: AnyGameDefinition,
  actingIds: readonly string[],
  nowMs: number,
  sockets: readonly WebSocket[],
  isPenaltyTimeout: boolean,
): { room: RoomInternalState; anyApplied: boolean; anyTakeover: boolean } {
  let curRoom = room;
  let anyApplied = false;
  let anyTakeover = false;

  for (const id of actingIds) {
    if (def.isGameOver(curRoom.gameState) !== null) break;
    const step = tryTimeoutActor(curRoom, def, id, nowMs, sockets, isPenaltyTimeout);
    if (!step) continue;
    curRoom = step.room;
    anyApplied = true;
    anyTakeover = anyTakeover || step.takeoverTriggered;
  }
  return { room: curRoom, anyApplied, anyTakeover };
}

/** Execute one bot step or all expired human simultaneous/sequential timeouts for an active match. */
export function runPlayingAlarm(
  room: RoomInternalState,
  def: AnyGameDefinition,
  nowMs: number,
  hooks: AlarmHooks,
): void {
  const actingIds = def.getActingPlayerIds(room.gameState);
  if (actingIds.length === 0) return;
  const isAutoAdvance = Boolean(def.getTimerPolicy?.(room.gameState, room.gameConfig)?.autoAdvance);
  if (!isAutoAdvance && tryRunBotStep(room, def, actingIds, nowMs, hooks)) return;
  if (room.turnDeadlineMs === null || nowMs < room.turnDeadlineMs) return;

  const sockets = hooks.getSockets();
  const batch = runTimeoutBatch(room, def, actingIds, nowMs, sockets, !isAutoAdvance);
  if (!batch.anyApplied) return;

  hooks.setRoom(batch.room);
  const shouldFlush = batch.anyTakeover || batch.room.status === 'finished';
  hooks.persist(nowMs, shouldFlush);
  if (shouldFlush) broadcastRoomSyncMessage(sockets, batch.room, def);
}
