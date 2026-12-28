import { type MatchPlayerSeat, type ViewerId, verifyGameDefinition } from '@bil/game-core';
import { PLAYER_COLORS } from '@bil/shared';
import { describe, expect, it } from 'vitest';
import {
  findWinningLoToRow,
  generateLoToTicket,
  LO_TO_COLS,
  LO_TO_MAX_BALL,
  LO_TO_NUMBERS_PER_ROW,
  LO_TO_ROWS,
  LoToCommandSchema,
  type LoToPlayerView,
  type LoToState,
  type LoToTicket,
  loToGameDefinition,
} from '../index';

function makeLoToSeats(count: number): MatchPlayerSeat[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    isBot: true,
    personality: 'balanced',
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length]!,
  }));
}

function getColumnExpectedRange(col: number): [number, number] {
  if (col === 0) return [1, 9];
  if (col === LO_TO_COLS - 1) return [80, 90];
  return [col * 10, col * 10 + 9];
}

function assertValidTicket(ticket: LoToTicket): void {
  expect(ticket).toHaveLength(LO_TO_ROWS);
  const seen = new Set<number>();

  for (const row of ticket) {
    expect(row).toHaveLength(LO_TO_COLS);
    const numbers: number[] = [];
    for (let col = 0; col < LO_TO_COLS; col += 1) {
      const cell = row[col];
      if (cell === null || cell === undefined) continue;
      const [min, max] = getColumnExpectedRange(col);
      expect(cell).toBeGreaterThanOrEqual(min);
      expect(cell).toBeLessThanOrEqual(max);
      expect(seen.has(cell)).toBe(false);
      seen.add(cell);
      numbers.push(cell);
    }
    expect(numbers).toHaveLength(LO_TO_NUMBERS_PER_ROW);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  }

  expect(seen.size).toBe(LO_TO_ROWS * LO_TO_NUMBERS_PER_ROW);
}

function checkLoToSecretLeak(
  _state: LoToState,
  _viewerId: ViewerId,
  projected: LoToPlayerView,
): string | null {
  const raw = projected as unknown as Record<string, unknown>;
  if ('deck' in raw) return 'Projected state exposes deck.';
  if ('drawPile' in raw) return 'Projected state exposes drawPile.';
  if ('rngState' in raw) return 'Projected state exposes rngState.';
  return null;
}

function findTicketNumberNotIn(ticket: LoToTicket, excluded: ReadonlySet<number>): number | null {
  for (const row of ticket) {
    for (const cell of row) {
      if (cell !== null && !excluded.has(cell)) return cell;
    }
  }
  return null;
}

function findFirstNumberOnTicket(ticket: LoToTicket): number {
  for (const row of ticket) {
    for (const cell of row) {
      if (cell !== null) return cell;
    }
  }
  throw new Error('Ticket has no numbers.');
}

function drawUntilMatch(state: LoToState, targetNumbers: ReadonlySet<number>): LoToState {
  let current = state;
  for (let i = 0; i < LO_TO_MAX_BALL; i += 1) {
    const caller = loToGameDefinition.getActingPlayerIds(current)[0]!;
    const res = loToGameDefinition.applyCommand(
      current,
      { type: 'DRAW_NUMBER', playerId: caller },
      { nowMs: 1_000 + i * 100 },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error);
    current = res.state;
    const last = current.deck.discardPile[current.deck.discardPile.length - 1]!;
    if (targetNumbers.has(last)) return current;
  }
  throw new Error('Target number was never drawn.');
}

function drawBalls(state: LoToState, count: number): LoToState {
  let current = state;
  for (let i = 0; i < count; i += 1) {
    const caller = loToGameDefinition.getActingPlayerIds(current)[0]!;
    const res = loToGameDefinition.applyCommand(
      current,
      { type: 'DRAW_NUMBER', playerId: caller },
      { nowMs: 2_000 + i * 100 },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error);
    current = res.state;
  }
  return current;
}

function markNumbers(state: LoToState, playerId: string, values: readonly number[]): LoToState {
  let current = state;
  for (const value of values) {
    const res = loToGameDefinition.applyCommand(
      current,
      { type: 'MARK_NUMBER', playerId, value },
      { nowMs: 3_000 + value },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error);
    current = res.state;
  }
  return current;
}

function drawUntilPlayerWins(state: LoToState, playerId: string): LoToState {
  let current = state;
  for (let i = 0; i < LO_TO_MAX_BALL; i += 1) {
    const caller = loToGameDefinition.getActingPlayerIds(current)[0]!;
    const res = loToGameDefinition.applyCommand(
      current,
      { type: 'DRAW_NUMBER', playerId: caller },
      { nowMs: 1_000 + i * 100 },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error);
    current = res.state;
    if (findWinningLoToRow(current.tickets[playerId]!, new Set(current.deck.discardPile))) {
      return current;
    }
  }
  throw new Error('Player never completed a row.');
}

describe('generateLoToTicket', () => {
  it('generates valid deterministic 3x9 Vietnamese Lo To tickets', () => {
    let rng = 12345;
    for (let i = 0; i < 20; i += 1) {
      const first = generateLoToTicket(rng);
      const second = generateLoToTicket(rng);
      expect(first.ticket).toEqual(second.ticket);
      expect(first.nextState).toBe(second.nextState);
      assertValidTicket(first.ticket);
      rng = first.nextState;
    }
  });
});

describe('loToGameDefinition rules', () => {
  it('draws all 90 balls without repeats or reshuffling and rejects the 91st draw', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 42,
      players: makeLoToSeats(3),
      config: { autoMark: true },
    });
    expect(init.events).toEqual([{ type: 'LO_TO_STARTED', totalBalls: LO_TO_MAX_BALL }]);

    let state = init.state;
    const seen = new Set<number>();
    for (let i = 0; i < LO_TO_MAX_BALL; i += 1) {
      const caller = loToGameDefinition.getActingPlayerIds(state)[0]!;
      const res = loToGameDefinition.applyCommand(
        state,
        { type: 'DRAW_NUMBER', playerId: caller },
        { nowMs: i * 100 },
      );
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      state = res.state;
      const drawnEvent = res.events[0]!;
      expect(drawnEvent.type).toBe('LO_TO_NUMBER_DRAWN');
      if (drawnEvent.type === 'LO_TO_NUMBER_DRAWN') {
        expect(seen.has(drawnEvent.value)).toBe(false);
        seen.add(drawnEvent.value);
      }
    }

    expect(seen.size).toBe(LO_TO_MAX_BALL);
    expect(state.deck.drawPile).toHaveLength(0);

    const extra = loToGameDefinition.applyCommand(
      state,
      { type: 'DRAW_NUMBER', playerId: 'p1' },
      { nowMs: 99_999 },
    );
    expect(extra.ok).toBe(false);
  });

  it('auto-marks matching tickets when autoMark is true', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 7,
      players: makeLoToSeats(2),
      config: { autoMark: true },
    });
    const p1Numbers = new Set(init.state.tickets.p1!.flat().filter((n): n is number => n !== null));
    const after = drawUntilMatch(init.state, p1Numbers);
    const last = after.deck.discardPile[after.deck.discardPile.length - 1]!;
    expect(after.marked.p1).toContain(last);
  });

  it('supports manual MARK_NUMBER when autoMark is false and rejects invalid marks', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 9,
      players: makeLoToSeats(2),
      config: { autoMark: false },
    });
    const p1Set = new Set(init.state.tickets.p1!.flat().filter((n): n is number => n !== null));
    const uncalled = findFirstNumberOnTicket(init.state.tickets.p1!);

    const uncalledRes = loToGameDefinition.applyCommand(
      init.state,
      { type: 'MARK_NUMBER', playerId: 'p1', value: uncalled },
      { nowMs: 100 },
    );
    expect(uncalledRes.ok).toBe(false);

    const after = drawUntilMatch(init.state, p1Set);
    const calledVal = after.deck.discardPile[after.deck.discardPile.length - 1]!;
    expect(after.marked.p1).toHaveLength(0);

    const validMark = loToGameDefinition.applyCommand(
      after,
      { type: 'MARK_NUMBER', playerId: 'p1', value: calledVal },
      { nowMs: 200 },
    );
    expect(validMark.ok).toBe(true);
    if (!validMark.ok) return;
    expect(validMark.state.marked.p1).toContain(calledVal);
    expect(validMark.events).toEqual([
      { type: 'LO_TO_NUMBER_MARKED', playerId: 'p1', value: calledVal },
    ]);

    const dupMark = loToGameDefinition.applyCommand(
      validMark.state,
      { type: 'MARK_NUMBER', playerId: 'p1', value: calledVal },
      { nowMs: 300 },
    );
    expect(dupMark.ok).toBe(false);

    const offTicket = findTicketNumberNotIn(validMark.state.tickets.p2!, p1Set);
    if (offTicket !== null) {
      const wrongState = drawUntilMatch(validMark.state, new Set([offTicket]));
      const offRes = loToGameDefinition.applyCommand(
        wrongState,
        { type: 'MARK_NUMBER', playerId: 'p1', value: offTicket },
        { nowMs: 400 },
      );
      expect(offRes.ok).toBe(false);
    }
  });

  it('handles valid out-of-turn CLAIM_KINH and false CLAIM_KINH properly', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 101,
      players: makeLoToSeats(3),
      config: { autoMark: true },
    });

    const falseRes = loToGameDefinition.applyCommand(
      init.state,
      { type: 'CLAIM_KINH', playerId: 'p2' },
      { nowMs: 100 },
    );
    expect(falseRes.ok).toBe(true);
    if (!falseRes.ok) return;
    expect(falseRes.events).toEqual([{ type: 'LO_TO_FALSE_KINH', playerId: 'p2' }]);
    expect(falseRes.state.winnerId).toBeNull();

    const ready = drawUntilPlayerWins(falseRes.state, 'p2');
    const winRes = loToGameDefinition.applyCommand(
      ready,
      { type: 'CLAIM_KINH', playerId: 'p2' },
      { nowMs: 200 },
    );
    expect(winRes.ok).toBe(true);
    if (!winRes.ok) return;
    expect(winRes.state.winnerId).toBe('p2');
    expect(winRes.state.winningRow).toHaveLength(LO_TO_NUMBERS_PER_ROW);
    expect(winRes.state.scores.p2).toBe(winRes.state.deck.drawPile.length + 10);
    expect(winRes.state.scores.p1).toBe(0);
    expect(loToGameDefinition.isGameOver(winRes.state)?.winnerIds).toEqual(['p2']);

    const postWinMark = loToGameDefinition.applyCommand(
      winRes.state,
      {
        type: 'MARK_NUMBER',
        playerId: 'p1',
        value: findFirstNumberOnTicket(winRes.state.tickets.p1!),
      },
      { nowMs: 300 },
    );
    expect(postWinMark.ok).toBe(false);
    const postWinClaim = loToGameDefinition.applyCommand(
      winRes.state,
      { type: 'CLAIM_KINH', playerId: 'p1' },
      { nowMs: 350 },
    );
    expect(postWinClaim.ok).toBe(false);
  });

  it('rejects out-of-turn DRAW_NUMBER and validates LoToCommandSchema bounds', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 12,
      players: makeLoToSeats(3),
      config: { autoMark: true },
    });
    const outOfTurn = loToGameDefinition.applyCommand(
      init.state,
      { type: 'DRAW_NUMBER', playerId: 'p2' },
      { nowMs: 100 },
    );
    expect(outOfTurn.ok).toBe(false);

    for (const badValue of [0, 91, 12.5]) {
      const parsed = LoToCommandSchema.safeParse({
        type: 'MARK_NUMBER',
        playerId: 'p1',
        value: badValue,
      });
      expect(parsed.success).toBe(false);
    }
    for (const goodValue of [1, 90]) {
      const parsed = LoToCommandSchema.safeParse({
        type: 'MARK_NUMBER',
        playerId: 'p1',
        value: goodValue,
      });
      expect(parsed.success).toBe(true);
    }
  });

  it('enforces a 2-draw cooldown lockout after a false CLAIM_KINH', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 33,
      players: makeLoToSeats(2),
      config: { autoMark: true },
    });
    const drawn1 = drawBalls(init.state, 1);
    const falseClaim = loToGameDefinition.applyCommand(
      drawn1,
      { type: 'CLAIM_KINH', playerId: 'p1' },
      { nowMs: 100 },
    );
    expect(falseClaim.ok).toBe(true);
    if (!falseClaim.ok) return;
    expect(falseClaim.events).toEqual([{ type: 'LO_TO_FALSE_KINH', playerId: 'p1' }]);
    expect(falseClaim.state.falseKinhLockoutUntilDrawnCount.p1).toBe(3);
    expect(
      loToGameDefinition.projectStateForPlayer(falseClaim.state, 'p1').myLockoutUntilDrawnCount,
    ).toBe(3);
    expect(loToGameDefinition.getLegalCommandTypes(falseClaim.state, 'p1')).not.toContain(
      'CLAIM_KINH',
    );

    const immediateRetry = loToGameDefinition.applyCommand(
      falseClaim.state,
      { type: 'CLAIM_KINH', playerId: 'p1' },
      { nowMs: 150 },
    );
    expect(immediateRetry).toEqual({ ok: false, error: 'False Kinh cooldown active.' });

    const drawn2 = drawBalls(falseClaim.state, 1);
    expect(
      loToGameDefinition.applyCommand(
        drawn2,
        { type: 'CLAIM_KINH', playerId: 'p1' },
        { nowMs: 200 },
      ),
    ).toEqual({
      ok: false,
      error: 'False Kinh cooldown active.',
    });

    const drawn3 = drawBalls(drawn2, 1);
    expect(loToGameDefinition.getLegalCommandTypes(drawn3, 'p1')).toContain('CLAIM_KINH');
    expect(
      loToGameDefinition.applyCommand(
        drawn3,
        { type: 'CLAIM_KINH', playerId: 'p1' },
        { nowMs: 300 },
      ).ok,
    ).toBe(true);
  });

  it('requires marked numbers for CLAIM_KINH when autoMark is false', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 101,
      players: makeLoToSeats(2),
      config: { autoMark: false },
    });
    const ready = drawUntilPlayerWins(init.state, 'p1');
    const winningNumbers = findWinningLoToRow(ready.tickets.p1!, new Set(ready.deck.discardPile))!;

    expect(loToGameDefinition.chooseBotCommand?.(ready, 'p1')?.type).not.toBe('CLAIM_KINH');
    expect(loToGameDefinition.chooseTimeoutCommand?.(ready, 'p1')?.type).not.toBe('CLAIM_KINH');

    const unmarkedClaim = loToGameDefinition.applyCommand(
      ready,
      { type: 'CLAIM_KINH', playerId: 'p1' },
      { nowMs: 100 },
    );
    expect(unmarkedClaim.ok).toBe(true);
    if (!unmarkedClaim.ok) return;
    expect(unmarkedClaim.events).toEqual([{ type: 'LO_TO_FALSE_KINH', playerId: 'p1' }]);

    const cooledDown = drawBalls(unmarkedClaim.state, 2);
    const marked = markNumbers(cooledDown, 'p1', winningNumbers);
    expect(loToGameDefinition.chooseBotCommand?.(marked, 'p1')).toEqual({
      type: 'CLAIM_KINH',
      playerId: 'p1',
    });

    const validClaim = loToGameDefinition.applyCommand(
      marked,
      { type: 'CLAIM_KINH', playerId: 'p1' },
      { nowMs: 400 },
    );
    expect(validClaim.ok).toBe(true);
    if (!validClaim.ok) return;
    expect(validClaim.state.winnerId).toBe('p1');
    expect(validClaim.state.winningRow).toEqual(winningNumbers);
  });

  it('never leaks drawPile or rngState in projected player or spectator views', () => {
    const init = loToGameDefinition.createInitialState({
      seed: 55,
      players: makeLoToSeats(2),
      config: { autoMark: true },
    });

    for (const viewer of ['p1', 'p2', 'spectator'] as const) {
      const view = loToGameDefinition.projectStateForPlayer(init.state, viewer);
      expect(checkLoToSecretLeak(init.state, viewer, view)).toBeNull();
      expect(view.remainingCount).toBe(LO_TO_MAX_BALL);
      expect(view.lastNumber).toBeNull();
      expect(view.myTicket !== null).toBe(viewer !== 'spectator');
    }

    const afterDraws = drawBalls(init.state, 3);
    const spectatorView = loToGameDefinition.projectStateForPlayer(afterDraws, 'spectator');
    expect(checkLoToSecretLeak(afterDraws, 'spectator', spectatorView)).toBeNull();
    expect(spectatorView.calledNumbers).toHaveLength(3);
    expect(spectatorView.lastNumber).toBe(afterDraws.deck.discardPile[2]);
    expect(spectatorView.remainingCount).toBe(LO_TO_MAX_BALL - 3);
    expect(spectatorView.myTicket).toBeNull();
    expect(spectatorView.myMarked).toEqual([]);
    expect(spectatorView.myLockoutUntilDrawnCount).toBe(0);
  });
});

describe('loToGameDefinition compliance', () => {
  it('passes verifyGameDefinition for 4 players (12 fuzz matches)', () => {
    const report = verifyGameDefinition(loToGameDefinition, {
      playerCount: 4,
      fuzzMatches: 12,
      maxCommandsPerMatch: 250,
      checkSecretLeak: checkLoToSecretLeak,
    });
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it('passes verifyGameDefinition for 2 players and 8 players', () => {
    for (const playerCount of [2, 8]) {
      const report = verifyGameDefinition(loToGameDefinition, {
        playerCount,
        fuzzMatches: 6,
        maxCommandsPerMatch: 250,
        checkSecretLeak: checkLoToSecretLeak,
      });
      expect(report.errors).toEqual([]);
      expect(report.ok).toBe(true);
    }
  });

  it('passes verifyGameDefinition with autoMark disabled', () => {
    const report = verifyGameDefinition(loToGameDefinition, {
      playerCount: 4,
      config: { autoMark: false },
      fuzzMatches: 6,
      maxCommandsPerMatch: 250,
      checkSecretLeak: checkLoToSecretLeak,
    });
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
  });
});
