import { describe, expect, it } from 'vitest';
import {
  clearPlayerBets,
  createChipLedger,
  createGrid,
  getGridCell,
  getPlayerBetTotal,
  hasCompletedRow,
  hasLineOfLength,
  placeChipBet,
  setGridCell,
  settleChipBets,
} from '../index';

type BauCuaSlot = 'bau' | 'cua' | 'tom' | 'ca' | 'ga' | 'nai';

describe('@bil/game-core bettingKit — createChipLedger', () => {
  it('initializes balances and empty bet lists for each player', () => {
    const ledger = createChipLedger<BauCuaSlot>(['p1', 'p2'], 100);
    expect(ledger.balances).toEqual({ p1: 100, p2: 100 });
    expect(ledger.bets).toEqual({ p1: [], p2: [] });
    expect(getPlayerBetTotal(ledger, 'p1')).toBe(0);
    expect(getPlayerBetTotal(ledger, 'unknown')).toBe(0);
  });

  it('allows zero startingChips and rejects negative, fractional, or non-finite values', () => {
    expect(createChipLedger(['p1'], 0).balances).toEqual({ p1: 0 });
    expect(() => createChipLedger(['p1'], -1)).toThrow(RangeError);
    expect(() => createChipLedger(['p1'], 10.5)).toThrow(RangeError);
    expect(() => createChipLedger(['p1'], Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => createChipLedger(['p1'], Number.NaN)).toThrow(RangeError);
  });
});

describe('@bil/game-core bettingKit — placeChipBet & clearPlayerBets', () => {
  it('deducts balance, appends distinct slots, and merges repeated bets on the same slot', () => {
    const initial = createChipLedger<BauCuaSlot>(['p1', 'p2'], 100);

    const first = placeChipBet(initial, 'p1', 'bau', 30);
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = placeChipBet(first.ledger, 'p1', 'cua', 20);
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    const merged = placeChipBet(second.ledger, 'p1', 'bau', 15);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;

    expect(initial.balances.p1).toBe(100);
    expect(initial.bets.p1).toEqual([]);
    expect(merged.ledger.balances).toEqual({ p1: 35, p2: 100 });
    expect(merged.ledger.bets.p1).toEqual([
      { slot: 'bau', amount: 45 },
      { slot: 'cua', amount: 20 },
    ]);
    expect(getPlayerBetTotal(merged.ledger, 'p1')).toBe(65);
  });

  it('rejects unknown player, non-positive, fractional, non-finite, and oversized bets', () => {
    const ledger = createChipLedger<BauCuaSlot>(['p1'], 50);

    expect(placeChipBet(ledger, 'ghost', 'bau', 10).ok).toBe(false);
    expect(placeChipBet(ledger, 'p1', 'bau', 0).ok).toBe(false);
    expect(placeChipBet(ledger, 'p1', 'bau', -5).ok).toBe(false);
    expect(placeChipBet(ledger, 'p1', 'bau', 2.5).ok).toBe(false);
    expect(placeChipBet(ledger, 'p1', 'bau', Number.NaN).ok).toBe(false);
    expect(placeChipBet(ledger, 'p1', 'bau', 51).ok).toBe(false);
    expect(ledger.balances.p1).toBe(50);
  });

  it('refunds all active bets back to the player balance on clearPlayerBets', () => {
    const initial = createChipLedger<BauCuaSlot>(['p1', 'p2'], 100);
    const betA = placeChipBet(initial, 'p1', 'tom', 40);
    if (!betA.ok) throw new Error(betA.error);
    const betB = placeChipBet(betA.ledger, 'p1', 'ca', 25);
    if (!betB.ok) throw new Error(betB.error);
    const betP2 = placeChipBet(betB.ledger, 'p2', 'ga', 10);
    if (!betP2.ok) throw new Error(betP2.error);

    const cleared = clearPlayerBets(betP2.ledger, 'p1');
    expect(cleared.balances).toEqual({ p1: 100, p2: 90 });
    expect(cleared.bets.p1).toEqual([]);
    expect(cleared.bets.p2).toEqual([{ slot: 'ga', amount: 10 }]);
    expect(clearPlayerBets(cleared, 'ghost')).toBe(cleared);
  });
});

describe('@bil/game-core bettingKit — settleChipBets', () => {
  it('applies 0x, 1x, 2x, 3x multipliers, clamps negatives to 0, computes deltas, and clears bets', () => {
    const initial = createChipLedger<BauCuaSlot>(['p1', 'p2', 'p3'], 100);
    const s1 = placeChipBet(initial, 'p1', 'bau', 10);
    if (!s1.ok) throw new Error(s1.error);
    const s2 = placeChipBet(s1.ledger, 'p1', 'cua', 10);
    if (!s2.ok) throw new Error(s2.error);
    const s3 = placeChipBet(s2.ledger, 'p2', 'tom', 20);
    if (!s3.ok) throw new Error(s3.error);
    const s4 = placeChipBet(s3.ledger, 'p2', 'ca', 15);
    if (!s4.ok) throw new Error(s4.error);
    const s5 = placeChipBet(s4.ledger, 'p2', 'ga', 5);
    if (!s5.ok) throw new Error(s5.error);

    const multipliers: Record<BauCuaSlot, number> = {
      bau: 0,
      cua: 1,
      tom: 2,
      ca: 3,
      ga: -2,
      nai: 0,
    };
    const settled = settleChipBets(s5.ledger, (slot) => multipliers[slot]);

    // p1: bau 10*0=0, cua 10*(1+1)=20 => payout 20, totalBet 20, delta 0, balance 80+20=100
    // p2: tom 20*(1+2)=60, ca 15*(1+3)=60, ga 5->0 => payout 120, totalBet 40, delta +80, balance 60+120=180
    // p3: no bets => payout 0, delta 0, balance 100
    expect(settled.payouts).toEqual({ p1: 20, p2: 120, p3: 0 });
    expect(settled.deltas).toEqual({ p1: 0, p2: 80, p3: 0 });
    expect(settled.ledger.balances).toEqual({ p1: 100, p2: 180, p3: 100 });
    expect(settled.ledger.bets).toEqual({ p1: [], p2: [], p3: [] });
  });
});

describe('@bil/game-core gridKit', () => {
  it('creates grids, reads cells safely, and updates immutably', () => {
    const grid = createGrid(2, 3, (row, col) => `${row}:${col}`);
    expect(grid).toEqual([
      ['0:0', '0:1', '0:2'],
      ['1:0', '1:1', '1:2'],
    ]);
    expect(getGridCell(grid, 1, 2)).toBe('1:2');
    expect(getGridCell(grid, -1, 0)).toBeUndefined();
    expect(getGridCell(grid, 0, 3)).toBeUndefined();
    expect(getGridCell(grid, 2, 0)).toBeUndefined();
    expect(getGridCell(grid, 0.5, 0)).toBeUndefined();

    const updated = setGridCell(grid, 0, 1, 'X');
    expect(updated).not.toBe(grid);
    expect(updated[0]).not.toBe(grid[0]);
    expect(updated[0]?.[1]).toBe('X');
    expect(grid[0]?.[1]).toBe('0:1');

    expect(setGridCell(grid, -1, 0, 'X')).toBe(grid);
    expect(setGridCell(grid, 5, 0, 'X')).toBe(grid);
    expect(setGridCell(grid, 0, 5, 'X')).toBe(grid);
  });

  it('detects completed rows for Lô Tô tickets and ignores empty rows', () => {
    const ticket = [
      [true, false, true],
      [true, true, true],
      [false, false, false],
    ];
    expect(hasCompletedRow(ticket, (marked) => marked)).toBe(true);
    expect(
      hasCompletedRow(
        [
          [true, false],
          [false, true],
        ],
        (marked) => marked,
      ),
    ).toBe(false);
    expect(hasCompletedRow([[]], (cell: boolean) => cell)).toBe(false);
  });

  it('detects horizontal, vertical, diagonal-down, and diagonal-up lines of targetLength', () => {
    const isX = (cell: string) => cell === 'X';
    const horizontal = createGrid(4, 4, (r, c) => (r === 2 && c >= 1 ? 'X' : '.'));
    const vertical = createGrid(4, 4, (r, c) => (c === 0 && r >= 1 ? 'X' : '.'));
    const diagDown = createGrid(4, 4, (r, c) => (r === c && r >= 1 ? 'X' : '.'));
    const diagUp = createGrid(4, 4, (r, c) => (r + c === 3 && r >= 1 ? 'X' : '.'));
    const broken = createGrid(4, 4, (r, c) =>
      r === 1 && (c === 0 || c === 2 || c === 3) ? 'X' : '.',
    );

    expect(hasLineOfLength(horizontal, 3, isX)).toBe(true);
    expect(hasLineOfLength(vertical, 3, isX)).toBe(true);
    expect(hasLineOfLength(diagDown, 3, isX)).toBe(true);
    expect(hasLineOfLength(diagUp, 3, isX)).toBe(true);
    expect(hasLineOfLength(horizontal, 4, isX)).toBe(false);
    expect(hasLineOfLength(broken, 3, isX)).toBe(false);
    expect(hasLineOfLength(horizontal, 0, isX)).toBe(false);
    expect(hasLineOfLength(horizontal, -2, isX)).toBe(false);
  });
});
