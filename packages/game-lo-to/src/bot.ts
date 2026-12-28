import { getLoToCallerId } from './rules';
import { findWinningLoToRow } from './ticket';
import type { LoToCommand, LoToState, LoToTicket } from './types';

function findUnmarkedCalledNumber(
  ticket: LoToTicket,
  calledSet: ReadonlySet<number>,
  markedSet: ReadonlySet<number>,
): number | null {
  for (const row of ticket) {
    for (const cell of row) {
      if (cell !== null && calledSet.has(cell) && !markedSet.has(cell)) {
        return cell;
      }
    }
  }
  return null;
}

function isLoToClaimLockedOut(state: LoToState, playerId: string): boolean {
  const lockoutUntil = state.falseKinhLockoutUntilDrawnCount[playerId] ?? 0;
  return state.deck.discardPile.length < lockoutUntil;
}

function hasClaimableLoToWin(
  state: LoToState,
  playerId: string,
  ticket: LoToTicket,
  calledSet: ReadonlySet<number>,
): boolean {
  if (isLoToClaimLockedOut(state, playerId)) return false;
  const winningSet = state.config.autoMark ? calledSet : new Set(state.marked[playerId] ?? []);
  return findWinningLoToRow(ticket, winningSet) !== null;
}

/** Choose a deterministic bot command: claim Kinh when complete, draw if caller, or dab manually. */
export function chooseLoToBotCommand(state: LoToState, botId: string): LoToCommand | null {
  if (state.winnerId !== null) return null;
  const ticket = state.tickets[botId];
  if (!ticket) return null;

  const calledSet = new Set(state.deck.discardPile);
  if (hasClaimableLoToWin(state, botId, ticket, calledSet)) {
    return { type: 'CLAIM_KINH', playerId: botId };
  }
  if (botId === getLoToCallerId(state) && state.deck.drawPile.length > 0) {
    return { type: 'DRAW_NUMBER', playerId: botId };
  }
  if (!state.config.autoMark) {
    const markedSet = new Set(state.marked[botId] ?? []);
    const unmarked = findUnmarkedCalledNumber(ticket, calledSet, markedSet);
    if (unmarked !== null) {
      return { type: 'MARK_NUMBER', playerId: botId, value: unmarked };
    }
  }
  return null;
}

/** Choose a safe timeout command: claim Kinh if complete, draw if caller with balls left, or null. */
export function chooseLoToTimeoutCommand(state: LoToState, playerId: string): LoToCommand | null {
  if (state.winnerId !== null) return null;
  const ticket = state.tickets[playerId];
  if (!ticket) return null;

  const calledSet = new Set(state.deck.discardPile);
  if (hasClaimableLoToWin(state, playerId, ticket, calledSet)) {
    return { type: 'CLAIM_KINH', playerId };
  }
  if (playerId === getLoToCallerId(state) && state.deck.drawPile.length > 0) {
    return { type: 'DRAW_NUMBER', playerId };
  }
  return null;
}
