/** Single wager entry placed by a player on a named betting slot. */
export interface ChipBet<TSlot extends string = string> {
  readonly slot: TSlot;
  readonly amount: number;
}

/** Immutable virtual chip balances and active bets keyed by player ID. */
export interface ChipLedger<TSlot extends string = string> {
  readonly balances: Readonly<Record<string, number>>;
  readonly bets: Readonly<Record<string, readonly ChipBet<TSlot>[]>>;
}

/** Create a ChipLedger where each player starts with startingChips and no active bets. */
export function createChipLedger<TSlot extends string = string>(
  playerIds: readonly string[],
  startingChips: number,
): ChipLedger<TSlot> {
  if (!Number.isInteger(startingChips) || startingChips < 0) {
    throw new RangeError('startingChips must be a non-negative finite integer');
  }
  const balances: Record<string, number> = {};
  const bets: Record<string, readonly ChipBet<TSlot>[]> = {};
  for (const playerId of playerIds) {
    balances[playerId] = startingChips;
    bets[playerId] = [];
  }
  return { balances, bets };
}

/** Sum the total chip stake across a list of bets. */
export function sumChipBets<TSlot extends string = string>(
  bets: readonly ChipBet<TSlot>[],
): number {
  return bets.reduce((sum, bet) => sum + bet.amount, 0);
}

/** Return the total chip amount currently wagered by playerId across all slots. */
export function getPlayerBetTotal<TSlot extends string = string>(
  ledger: ChipLedger<TSlot>,
  playerId: string,
): number {
  if (!Object.hasOwn(ledger.bets, playerId)) return 0;
  return sumChipBets(ledger.bets[playerId] ?? []);
}

function upsertChipBet<TSlot extends string>(
  existing: readonly ChipBet<TSlot>[],
  slot: TSlot,
  amount: number,
): ChipBet<TSlot>[] {
  const index = existing.findIndex((bet) => bet.slot === slot);
  if (index === -1) return [...existing, { slot, amount }];
  return existing.map((bet, i) =>
    i === index ? { slot: bet.slot, amount: bet.amount + amount } : bet,
  );
}

/** Deduct amount from playerId and merge into their slot bet, rejecting invalid wagers. */
export function placeChipBet<TSlot extends string = string>(
  ledger: ChipLedger<TSlot>,
  playerId: string,
  slot: TSlot,
  amount: number,
): { ok: true; ledger: ChipLedger<TSlot> } | { ok: false; error: string } {
  if (!Object.hasOwn(ledger.balances, playerId)) {
    return { ok: false, error: 'Unknown player' };
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, error: 'Bet amount must be a positive integer' };
  }
  const balance = ledger.balances[playerId] ?? 0;
  if (amount > balance) {
    return { ok: false, error: 'Insufficient chip balance' };
  }
  const currentBets = ledger.bets[playerId] ?? [];
  return {
    ok: true,
    ledger: {
      balances: { ...ledger.balances, [playerId]: balance - amount },
      bets: { ...ledger.bets, [playerId]: upsertChipBet(currentBets, slot, amount) },
    },
  };
}

/** Refund all active bets for playerId back into their balance and clear their bet list. */
export function clearPlayerBets<TSlot extends string = string>(
  ledger: ChipLedger<TSlot>,
  playerId: string,
): ChipLedger<TSlot> {
  if (!Object.hasOwn(ledger.balances, playerId)) return ledger;
  const refund = getPlayerBetTotal(ledger, playerId);
  const currentBalance = ledger.balances[playerId] ?? 0;
  return {
    balances: { ...ledger.balances, [playerId]: currentBalance + refund },
    bets: { ...ledger.bets, [playerId]: [] },
  };
}

function computeBetPayout<TSlot extends string>(
  bet: ChipBet<TSlot>,
  multiplierForSlot: (slot: TSlot) => number,
): number {
  const mult = multiplierForSlot(bet.slot);
  if (mult <= 0) return 0;
  return bet.amount + bet.amount * mult;
}

/** Settle all active bets: mult <= 0 pays 0, mult > 0 credits amount * (1 + mult) and clears bets. */
export function settleChipBets<TSlot extends string = string>(
  ledger: ChipLedger<TSlot>,
  multiplierForSlot: (slot: TSlot) => number,
): { ledger: ChipLedger<TSlot>; payouts: Record<string, number>; deltas: Record<string, number> } {
  const balances: Record<string, number> = {};
  const bets: Record<string, readonly ChipBet<TSlot>[]> = {};
  const payouts: Record<string, number> = {};
  const deltas: Record<string, number> = {};

  for (const playerId of Object.keys(ledger.balances)) {
    const playerBets = ledger.bets[playerId] ?? [];
    const totalBet = getPlayerBetTotal(ledger, playerId);
    const payout = playerBets.reduce(
      (sum, bet) => sum + computeBetPayout(bet, multiplierForSlot),
      0,
    );
    const currentBalance = ledger.balances[playerId] ?? 0;

    balances[playerId] = currentBalance + payout;
    bets[playerId] = [];
    payouts[playerId] = payout;
    deltas[playerId] = payout - totalBet;
  }

  return { ledger: { balances, bets }, payouts, deltas };
}
