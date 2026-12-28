import type {
  BauCuaDiceRoll,
  BauCuaEvent,
  BauCuaMascot,
  BauCuaPlayerView,
} from '@bil/game-bau-cua';
import { type ChipBet, sumChipBets } from '@bil/game-core';
import { toTokenKind } from '@bil/shared';
import type { GameWinnerLeaderboardEntry, SeatStripItem, UI_COPY } from '@bil/ui';

/** Supported UI languages for Bầu Cua Tôm Cá views. */
export type BauCuaLanguage = 'vi' | 'en';

/** Localized dictionary entry for UI_COPY. */
export type BauCuaCopyDict = (typeof UI_COPY)['vi'] | (typeof UI_COPY)['en'];

/** Sound effect identifiers emitted by Bầu Cua gameplay events. */
export type BauCuaSfxId = 'roundStart' | 'chipClink' | 'diceRoll' | 'coinArc' | 'victory';

/** Visual styling metadata for rendering a Bầu Cua mascot tile and die face. */
export interface BauCuaMascotVisual {
  readonly tileBgClass: string;
  readonly borderClass: string;
  readonly accentTextClass: string;
}

/** Tactile wagering chip denominations shown in ChipAmountPicker. */
export const BAU_CUA_CHIP_AMOUNTS = [50, 100, 200, 500] as const;

/** Offline bot match player counts selectable in the lobby. */
export const BAU_CUA_PLAYER_COUNTS = [2, 3, 4, 6] as const;

/** Starting chip stack presets selectable in the lobby. */
export const BAU_CUA_STARTING_CHIPS = [500, 1000, 2000] as const;

/** Maximum round count presets selectable in the lobby. */
export const BAU_CUA_MAX_ROUNDS = [5, 10, 15] as const;

/** Festive Tết color palette for each of the six Bầu Cua mascots. */
export const BAU_CUA_MASCOT_VISUALS: Readonly<Record<BauCuaMascot, BauCuaMascotVisual>> = {
  bau: {
    tileBgClass: 'from-emerald-950/95 via-emerald-900/90 to-stone-950/95',
    borderClass: 'border-emerald-300/45',
    accentTextClass: 'text-emerald-200',
  },
  cua: {
    tileBgClass: 'from-red-950/95 via-rose-900/90 to-stone-950/95',
    borderClass: 'border-rose-300/45',
    accentTextClass: 'text-rose-200',
  },
  tom: {
    tileBgClass: 'from-orange-950/95 via-amber-900/90 to-stone-950/95',
    borderClass: 'border-orange-300/45',
    accentTextClass: 'text-orange-200',
  },
  ca: {
    tileBgClass: 'from-sky-950/95 via-blue-900/90 to-stone-950/95',
    borderClass: 'border-sky-300/45',
    accentTextClass: 'text-sky-200',
  },
  ga: {
    tileBgClass: 'from-amber-950/95 via-yellow-900/85 to-stone-950/95',
    borderClass: 'border-amber-300/50',
    accentTextClass: 'text-amber-200',
  },
  nai: {
    tileBgClass: 'from-stone-900/95 via-amber-950/90 to-stone-950/95',
    borderClass: 'border-yellow-200/40',
    accentTextClass: 'text-yellow-100',
  },
};

/** Return the localized mascot label from UI_COPY for the given Bầu Cua mascot. */
export function getBauCuaMascotLabel(mascot: BauCuaMascot, t: BauCuaCopyDict): string {
  const map: Record<BauCuaMascot, string> = {
    bau: t.bauCuaMascotBau,
    cua: t.bauCuaMascotCua,
    tom: t.bauCuaMascotTom,
    ca: t.bauCuaMascotCa,
    ga: t.bauCuaMascotGa,
    nai: t.bauCuaMascotNai,
  };
  return map[mascot];
}

/** Build descending chip standings for GameWinnerOverlay at the end of a Bầu Cua match. */
export function buildBauCuaLeaderboard(
  view: BauCuaPlayerView,
  t: BauCuaCopyDict,
): GameWinnerLeaderboardEntry[] {
  return [...view.players]
    .sort((a, b) => (view.balances[b.id] ?? 0) - (view.balances[a.id] ?? 0))
    .map((player, idx) => ({
      id: player.id,
      name: `#${idx + 1} ${player.name}`,
      scoreText: `${view.balances[player.id] ?? 0} ${t.bauCuaChipsUnit}`,
      highlight: view.winnerIds.includes(player.id),
    }));
}

function appendBauCuaEventSfx(event: BauCuaEvent, out: BauCuaSfxId[]): void {
  switch (event.type) {
    case 'BAU_CUA_ROUND_STARTED':
      out.push('roundStart');
      break;
    case 'BAU_CUA_BET_PLACED':
    case 'BAU_CUA_BETS_CLEARED':
    case 'BAU_CUA_PLAYER_LOCKED':
      out.push('chipClink');
      break;
    case 'BAU_CUA_ROUND_REVEALED':
      out.push('diceRoll');
      if (Object.values(event.payouts).some((payout) => payout > 0)) {
        out.push('coinArc');
      }
      break;
    case 'BAU_CUA_GAME_WON':
      out.push('victory');
      break;
  }
}

/** Map Bầu Cua domain events to procedural @bil/audio soundEngine SFX IDs. */
export function mapBauCuaEventsToSfx(events: readonly BauCuaEvent[]): BauCuaSfxId[] {
  const sfx: BauCuaSfxId[] = [];
  for (const ev of events) {
    appendBauCuaEventSfx(ev, sfx);
  }
  return sfx;
}

/** Sum wager amounts placed by one player on a specific mascot. */
export function sumPlayerMascotBet(
  bets: readonly ChipBet<BauCuaMascot>[] | undefined,
  mascot: BauCuaMascot,
): number {
  if (!bets) return 0;
  let total = 0;
  for (const bet of bets) {
    if (bet.slot === mascot) total += bet.amount;
  }
  return total;
}

/** Sum all wager amounts placed by one player across every mascot. */
export function sumPlayerTotalBet(bets: readonly ChipBet<BauCuaMascot>[] | undefined): number {
  return bets ? sumChipBets(bets) : 0;
}

/** Sum wager amounts placed by all players on a specific mascot. */
export function sumTableMascotBets(
  betsByPlayer: Readonly<Record<string, readonly ChipBet<BauCuaMascot>[]>>,
  mascot: BauCuaMascot,
): number {
  let total = 0;
  for (const bets of Object.values(betsByPlayer)) {
    total += sumPlayerMascotBet(bets, mascot);
  }
  return total;
}

/** Count how many dice in a three-die roll match the given mascot. */
export function countDieMatches(dice: BauCuaDiceRoll | null, mascot: BauCuaMascot): number {
  if (!dice) return 0;
  let matches = 0;
  for (const face of dice) {
    if (face === mascot) matches += 1;
  }
  return matches;
}

/** Format a signed chip delta with leading '+' for positive values and no currency symbols. */
export function formatSignedChips(delta: number): string {
  if (delta > 0) return `+${delta}`;
  return `${delta}`;
}

/** Input context used to build PlayerSeatStrip entries for Bầu Cua seats. */
export interface BauCuaSeatContext {
  readonly view: BauCuaPlayerView;
  readonly localPlayerId: string | null;
  readonly t: BauCuaCopyDict;
}

function resolveSeatAlertText(playerId: string, ctx: BauCuaSeatContext): string | undefined {
  const { view, t } = ctx;
  if (view.phase === 'BETTING' && view.lockedPlayerIds.includes(playerId)) {
    return t.bauCuaLockedBadge;
  }
  if (view.phase === 'REVEALED' || view.phase === 'GAME_OVER') {
    const delta = view.lastDeltas[playerId] ?? 0;
    if (delta !== 0) return `${formatSignedChips(delta)} ${t.bauCuaChipsUnit}`;
  }
  return undefined;
}

/** Convert Bầu Cua player state into SeatStripItem records for PlayerSeatStrip. */
export function buildBauCuaSeatItems(ctx: BauCuaSeatContext): SeatStripItem[] {
  const { view, localPlayerId, t } = ctx;
  return view.players.map((player) => {
    const balance = view.balances[player.id] ?? 0;
    const isActive =
      view.phase === 'BETTING'
        ? view.pendingPlayerIds.includes(player.id)
        : view.winnerIds.includes(player.id);
    return {
      id: player.id,
      name: player.name,
      avatar: toTokenKind(player.avatar),
      color: player.color,
      isActive,
      isLocal: player.id === localPlayerId,
      isBot: player.isBot,
      badgeText: `${balance} ${t.bauCuaChipsUnit}`,
      alertText: resolveSeatAlertText(player.id, ctx),
    };
  });
}

/** Pick the largest affordable chip denomination up to balance when current exceeds it. */
export function pickAffordableBauCuaChip(current: number, balance: number): number {
  if (balance <= 0 || current <= balance) return current;
  for (let i = BAU_CUA_CHIP_AMOUNTS.length - 1; i >= 0; i -= 1) {
    const amt = BAU_CUA_CHIP_AMOUNTS[i]!;
    if (amt <= balance) return amt;
  }
  return balance;
}

function resolveLocalPlayerSnapshot(view: BauCuaPlayerView, localPlayerId: string | null) {
  const displayBets = view.phase === 'BETTING' ? view.bets : view.lastRoundBets;
  if (!localPlayerId) {
    return { myBalance: 0, displayBets, myBets: undefined, isLocked: false, isExpected: false };
  }
  return {
    myBalance: view.balances[localPlayerId] ?? 0,
    displayBets,
    myBets: displayBets[localPlayerId],
    isLocked: view.lockedPlayerIds.includes(localPlayerId),
    isExpected: view.pendingPlayerIds.includes(localPlayerId),
  };
}

/** Derive interactive betting and round-progression flags for the local Bầu Cua viewer. */
export function deriveBauCuaControls(
  view: BauCuaPlayerView,
  localPlayerId: string | null,
  isSpectator: boolean,
  selectedChip: number,
) {
  const snap = resolveLocalPlayerSnapshot(view, localPlayerId);
  const myTotalBet = sumPlayerTotalBet(snap.myBets);
  const canBetNow = !isSpectator && view.phase === 'BETTING' && snap.isExpected && !snap.isLocked;
  const effectiveChip = pickAffordableBauCuaChip(selectedChip, snap.myBalance);
  return {
    ...snap,
    myTotalBet,
    canBetNow,
    effectiveChip,
    isRevealed: view.phase !== 'BETTING',
    showNextRound: view.phase === 'REVEALED' && !isSpectator && localPlayerId !== null,
    canClear: canBetNow && myTotalBet > 0,
    canPlaceChip: canBetNow && snap.myBalance > 0 && effectiveChip <= snap.myBalance,
  };
}
