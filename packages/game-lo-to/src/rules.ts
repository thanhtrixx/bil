import {
  createShuffledDeck,
  discardCard,
  drawFromDeck,
  getTopDiscard,
  type MatchSetup,
  mapMatchPlayers,
  type TransitionResult,
  type ViewerId,
} from '@bil/game-core';
import { findWinningLoToRow, generateLoToTicket, loToTicketContains } from './ticket';
import {
  LO_TO_MAX_BALL,
  LO_TO_MIN_BALL,
  type LoToCommand,
  type LoToEvent,
  type LoToGameConfig,
  type LoToPlayerView,
  type LoToState,
  type LoToTicket,
  type LoToTicketSummary,
} from './types';

const LO_TO_FALSE_KINH_LOCKOUT_DRAWS = 2;

const LO_TO_ALL_BALLS = Array.from(
  { length: LO_TO_MAX_BALL - LO_TO_MIN_BALL + 1 },
  (_, index) => LO_TO_MIN_BALL + index,
);

function requireActiveLoToTicket(
  state: LoToState,
  playerId: string,
): { ok: true; ticket: LoToTicket } | { ok: false; error: string } {
  if (state.winnerId !== null) return { ok: false, error: 'Match has already ended.' };
  const ticket = state.tickets[playerId];
  if (!ticket) return { ok: false, error: 'Unknown player.' };
  return { ok: true, ticket };
}

/** Return the player ID currently responsible for drawing the next ball, or null if game ended. */
export function getLoToCallerId(state: LoToState): string | null {
  if (state.winnerId !== null || state.players.length === 0) return null;
  const idx =
    ((state.callerIndex % state.players.length) + state.players.length) % state.players.length;
  return state.players[idx]?.id ?? null;
}

/** Initialize a deterministic Lô Tô match with shuffled 1..90 drum and unique 3x9 player tickets. */
export function createInitialLoToState(setup: MatchSetup<LoToGameConfig>): {
  state: LoToState;
  events: readonly LoToEvent[];
} {
  const { players } = mapMatchPlayers(setup.players);
  const initialDeck = createShuffledDeck(LO_TO_ALL_BALLS, setup.seed, true);
  let rngState = initialDeck.rngState;
  const tickets: Record<string, LoToTicket> = {};
  const marked: Record<string, number[]> = {};
  const scores: Record<string, number> = {};

  for (const player of players) {
    const generated = generateLoToTicket(rngState);
    tickets[player.id] = generated.ticket;
    rngState = generated.nextState;
    marked[player.id] = [];
    scores[player.id] = 0;
  }

  const state: LoToState = {
    deck: { ...initialDeck, rngState },
    players,
    tickets,
    marked,
    falseKinhLockoutUntilDrawnCount: {},
    callerIndex: 0,
    config: setup.config,
    winnerId: null,
    winningRow: [],
    scores,
  };

  return {
    state,
    events: [{ type: 'LO_TO_STARTED', totalBalls: LO_TO_MAX_BALL }],
  };
}

function autoMarkDrawnBall(
  state: LoToState,
  value: number,
): { marked: Record<string, readonly number[]>; events: LoToEvent[] } {
  const nextMarked: Record<string, readonly number[]> = { ...state.marked };
  const events: LoToEvent[] = [];
  if (!state.config.autoMark) return { marked: nextMarked, events };

  for (const player of state.players) {
    const ticket = state.tickets[player.id];
    const current = nextMarked[player.id] ?? [];
    if (!ticket || !loToTicketContains(ticket, value) || current.includes(value)) continue;
    nextMarked[player.id] = [...current, value];
    events.push({ type: 'LO_TO_NUMBER_MARKED', playerId: player.id, value });
  }
  return { marked: nextMarked, events };
}

function applyLoToDrawNumber(
  state: LoToState,
  playerId: string,
): TransitionResult<LoToState, LoToEvent> {
  if (state.winnerId !== null) return { ok: false, error: 'Match has already ended.' };
  const callerId = getLoToCallerId(state);
  if (playerId !== callerId) return { ok: false, error: 'Not your turn to draw.' };
  if (state.deck.drawPile.length === 0) return { ok: false, error: 'No balls left to draw.' };

  // Keep all discards permanently so the 90-ball drum never reshuffles.
  const drawnResult = drawFromDeck(state.deck, 1, Number.POSITIVE_INFINITY);
  const value = drawnResult.drawn[0];
  if (value === undefined) return { ok: false, error: 'No balls left to draw.' };

  const nextDeck = discardCard(drawnResult.deck, value);
  const markUpdate = autoMarkDrawnBall(state, value);
  const nextCallerIndex = (state.callerIndex + 1) % state.players.length;

  const events: LoToEvent[] = [
    { type: 'LO_TO_NUMBER_DRAWN', value, remaining: nextDeck.drawPile.length },
    ...markUpdate.events,
  ];

  return {
    ok: true,
    state: {
      ...state,
      deck: nextDeck,
      marked: markUpdate.marked,
      callerIndex: nextCallerIndex,
    },
    events,
  };
}

function applyLoToMarkNumber(
  state: LoToState,
  playerId: string,
  value: number,
): TransitionResult<LoToState, LoToEvent> {
  const active = requireActiveLoToTicket(state, playerId);
  if (!active.ok) return active;
  if (!state.deck.discardPile.includes(value)) {
    return { ok: false, error: 'Number has not been called yet.' };
  }
  if (!loToTicketContains(active.ticket, value)) {
    return { ok: false, error: 'Number is not on your ticket.' };
  }
  const current = state.marked[playerId] ?? [];
  if (current.includes(value)) return { ok: false, error: 'Number is already marked.' };

  return {
    ok: true,
    state: {
      ...state,
      marked: { ...state.marked, [playerId]: [...current, value] },
    },
    events: [{ type: 'LO_TO_NUMBER_MARKED', playerId, value }],
  };
}

function buildLoToScores(state: LoToState, winnerId: string): Record<string, number> {
  const scores: Record<string, number> = {};
  const winPoints = state.deck.drawPile.length + 10;
  for (const player of state.players) {
    scores[player.id] = player.id === winnerId ? winPoints : 0;
  }
  return scores;
}

function applyLoToClaimKinh(
  state: LoToState,
  playerId: string,
): TransitionResult<LoToState, LoToEvent> {
  const active = requireActiveLoToTicket(state, playerId);
  if (!active.ok) return active;

  const drawnCount = state.deck.discardPile.length;
  const lockoutUntil = state.falseKinhLockoutUntilDrawnCount[playerId] ?? 0;
  if (drawnCount < lockoutUntil) {
    return { ok: false, error: 'False Kinh cooldown active.' };
  }

  const eligibleSet = new Set(
    state.config.autoMark ? state.deck.discardPile : (state.marked[playerId] ?? []),
  );
  const winningRow = findWinningLoToRow(active.ticket, eligibleSet);
  if (!winningRow) {
    return {
      ok: true,
      state: {
        ...state,
        falseKinhLockoutUntilDrawnCount: {
          ...state.falseKinhLockoutUntilDrawnCount,
          [playerId]: drawnCount + LO_TO_FALSE_KINH_LOCKOUT_DRAWS,
        },
      },
      events: [{ type: 'LO_TO_FALSE_KINH', playerId }],
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      winnerId: playerId,
      winningRow,
      scores: buildLoToScores(state, playerId),
    },
    events: [{ type: 'LO_TO_GAME_WON', winnerId: playerId, winningRow }],
  };
}

/** Apply a validated Lô Tô command purely and return the next state and domain events. */
export function applyLoToCommand(
  state: LoToState,
  command: LoToCommand,
): TransitionResult<LoToState, LoToEvent> {
  if (command.type === 'DRAW_NUMBER') return applyLoToDrawNumber(state, command.playerId);
  if (command.type === 'MARK_NUMBER') {
    return applyLoToMarkNumber(state, command.playerId, command.value);
  }
  return applyLoToClaimKinh(state, command.playerId);
}

/** Return command types currently legal for playerId in the given Lô Tô state. */
export function getLoToLegalCommandTypes(state: LoToState, playerId: string): readonly string[] {
  if (state.winnerId !== null || !Object.hasOwn(state.tickets, playerId)) return [];
  const legal: string[] = [];
  if (playerId === getLoToCallerId(state) && state.deck.drawPile.length > 0) {
    legal.push('DRAW_NUMBER');
  }
  if (!state.config.autoMark && state.deck.discardPile.length > 0) {
    legal.push('MARK_NUMBER');
  }
  const drawnCount = state.deck.discardPile.length;
  const lockoutUntil = state.falseKinhLockoutUntilDrawnCount[playerId] ?? 0;
  if (drawnCount > 0 && drawnCount >= lockoutUntil) {
    legal.push('CLAIM_KINH');
  }
  return legal;
}

function summarizeLoToTicket(
  playerId: string,
  ticket: LoToTicket,
  calledSet: ReadonlySet<number>,
  markedCount: number,
): LoToTicketSummary {
  const rowProgress = ticket.map(
    (row) => row.filter((cell) => cell !== null && calledSet.has(cell)).length,
  );
  let bestRowMatched = 0;
  for (const matched of rowProgress) {
    if (matched > bestRowMatched) bestRowMatched = matched;
  }
  return {
    playerId,
    bestRowMatched,
    rowProgress,
    totalMarked: markedCount,
  };
}

function cloneLoToTicket(ticket: LoToTicket): LoToTicket {
  return ticket.map((row) => [...row]);
}

/** Project Lô Tô state for viewerId without exposing deck.drawPile or deck.rngState. */
export function projectLoToStateForPlayer(state: LoToState, viewerId: ViewerId): LoToPlayerView {
  const calledSet = new Set(state.deck.discardPile);
  const ticketSummaries: Record<string, LoToTicketSummary> = {};
  const allTickets: Record<string, LoToTicket> = {};

  for (const player of state.players) {
    const ticket = state.tickets[player.id];
    if (!ticket) continue;
    allTickets[player.id] = cloneLoToTicket(ticket);
    ticketSummaries[player.id] = summarizeLoToTicket(
      player.id,
      ticket,
      calledSet,
      state.marked[player.id]?.length ?? 0,
    );
  }

  const isKnownPlayer = viewerId !== 'spectator' && Object.hasOwn(state.tickets, viewerId);
  const myTicket = isKnownPlayer ? cloneLoToTicket(state.tickets[viewerId]!) : null;
  const myMarked = isKnownPlayer ? [...(state.marked[viewerId] ?? [])] : [];
  const myLockoutUntilDrawnCount = isKnownPlayer
    ? (state.falseKinhLockoutUntilDrawnCount[viewerId] ?? 0)
    : 0;

  return {
    players: state.players,
    calledNumbers: [...state.deck.discardPile],
    lastNumber: getTopDiscard(state.deck),
    remainingCount: state.deck.drawPile.length,
    myTicket,
    myMarked,
    myLockoutUntilDrawnCount,
    ticketSummaries,
    allTickets,
    callerPlayerId: getLoToCallerId(state),
    config: state.config,
    winnerId: state.winnerId,
    winningRow: [...state.winningRow],
    scores: { ...state.scores },
  };
}
