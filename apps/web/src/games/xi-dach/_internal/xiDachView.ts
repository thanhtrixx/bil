import type { SoundEffectId } from '@bil/audio';
import {
  evaluateXiDachHand,
  type XiDachEvent,
  type XiDachGameConfig,
  type XiDachHandEvaluation,
  type XiDachHandRank,
  type XiDachOutcome,
  type XiDachPlayerView,
  type XiDachSettlementEntry,
} from '@bil/game-xi-dach';
import type { GameWinnerLeaderboardEntry, SeatStripItem, UI_COPY } from '@bil/ui';
import { buildBaseSeatStripItem } from '../../shared';

/** Supported UI languages for Xì Dách Tết. */
export type XiDachLanguage = 'vi' | 'en';

/** Localized UI copy dictionary type for Xì Dách Tết. */
export type XiDachCopy = (typeof UI_COPY)[XiDachLanguage];

/** Chip wagering denominations offered during BETTING phase. */
export const XI_DACH_CHIP_AMOUNTS = [50, 100, 200, 500] as const;

/** Supported offline player counts (1 dealer + N-1 players). */
export const XI_DACH_PLAYER_COUNTS = [2, 3, 4, 6] as const;

/** Preset starting chip stacks for new matches. */
export const XI_DACH_STARTING_CHIPS = [500, 1000, 2000, 5000] as const;

/** Preset max round limits for new matches. */
export const XI_DACH_MAX_ROUNDS = [4, 8, 12, 16] as const;

/** Default configuration for Xì Dách Tết matches. */
export const XI_DACH_DEFAULT_CONFIG: XiDachGameConfig = { startingChips: 1000, maxRounds: 8 };

/** Stable slot keys for rendering up to 5 face-down cards without array index keys. */
export const XI_DACH_HIDDEN_SLOT_KEYS = [
  'xd-slot-a',
  'xd-slot-b',
  'xd-slot-c',
  'xd-slot-d',
  'xd-slot-e',
] as const;

/** Domain event to @bil/audio SoundEffectId mapping table for Xì Dách Tết. */
export const XI_DACH_SFX_TABLE: Partial<Record<XiDachEvent['type'], SoundEffectId>> = {
  ROUND_STARTED: 'roundStart',
  BET_PLACED: 'chipClink',
  BET_LOCKED: 'chipClink',
  CARDS_DEALT: 'cardDeal',
  PLAYER_HIT: 'cardDeal',
  ROUND_REVEALED: 'coinArc',
  GAME_FINISHED: 'victory',
};

type XiDachRankCopyKey =
  | 'xiDachRankXiBang'
  | 'xiDachRankXiDach'
  | 'xiDachRankNguLinh'
  | 'xiDachRankNormal'
  | 'xiDachRankNon'
  | 'xiDachRankBust';

const RANK_COPY_KEYS: Record<XiDachHandRank, XiDachRankCopyKey> = {
  xi_bang: 'xiDachRankXiBang',
  xi_dach: 'xiDachRankXiDach',
  ngu_linh: 'xiDachRankNguLinh',
  normal: 'xiDachRankNormal',
  non: 'xiDachRankNon',
  bust: 'xiDachRankBust',
};

/** Badge style classes keyed by Xì Dách round outcome. */
export const XI_DACH_OUTCOME_STYLE: Record<XiDachOutcome, string> = {
  win: 'border-emerald-300/60 bg-emerald-500/20 text-emerald-200',
  loss: 'border-rose-300/60 bg-rose-500/20 text-rose-200',
  push: 'border-amber-200/50 bg-amber-500/20 text-amber-100',
};

/** Read a validated Xì Dách config object from arbitrary room metadata. */
export function readXiDachConfig(raw: unknown): XiDachGameConfig {
  const src = raw && typeof raw === 'object' ? (raw as Partial<XiDachGameConfig>) : {};
  return {
    startingChips:
      typeof src.startingChips === 'number'
        ? src.startingChips
        : XI_DACH_DEFAULT_CONFIG.startingChips,
    maxRounds: typeof src.maxRounds === 'number' ? src.maxRounds : XI_DACH_DEFAULT_CONFIG.maxRounds,
  };
}

/** Format a Xì Dách hand evaluation into a localized rank and total label. */
export function formatXiDachRank(ev: XiDachHandEvaluation, t: XiDachCopy): string {
  const label = t[RANK_COPY_KEYS[ev.rank]];
  return ev.rank === 'xi_bang' || ev.rank === 'xi_dach' ? label : `${label} · ${ev.total}`;
}

/** Format a numeric chip delta with explicit leading plus for positive gains. */
export function formatXiDachDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : `${delta}`;
}

/** Return localized phase badge text and Tailwind color classes. */
export function getXiDachPhaseMeta(phase: XiDachPlayerView['phase'], t: XiDachCopy) {
  if (phase === 'BETTING') {
    return {
      label: t.xiDachPhaseBetting,
      tone: 'border-amber-300/60 bg-amber-500/20 text-amber-200',
    };
  }
  if (phase === 'PLAYER_TURNS') {
    return { label: t.xiDachPhasePlayers, tone: 'border-sky-300/60 bg-sky-500/20 text-sky-200' };
  }
  if (phase === 'DEALER_TURN') {
    return {
      label: t.xiDachPhaseDealer,
      tone: 'border-rose-300/60 bg-rose-500/25 text-rose-100',
    };
  }
  return {
    label: t.xiDachPhaseRevealed,
    tone: 'border-emerald-300/60 bg-emerald-500/20 text-emerald-200',
  };
}

function buildSeatAlert(
  view: XiDachPlayerView,
  playerId: string,
  settlement: XiDachSettlementEntry | undefined,
): string | undefined {
  if (settlement) return formatXiDachDelta(settlement.delta);
  if (playerId === view.dealerId) return undefined;
  if (view.phase === 'BETTING') {
    const bet = view.bets[playerId] ?? 0;
    const isLocked = !view.pendingBetIds.includes(playerId);
    if (isLocked) return `✓ ${bet}`;
    return bet > 0 ? `${bet}` : undefined;
  }
  return view.stoodIds.includes(playerId) ? '✓' : undefined;
}

/** Map Xì Dách player state into SeatStripItem records for PlayerSeatStrip. */
export function buildXiDachSeatItems(
  view: XiDachPlayerView,
  localPlayerId: string | null,
  t: XiDachCopy,
): SeatStripItem[] {
  const byId = new Map(view.lastSettlements.map((entry) => [entry.playerId, entry]));
  return view.players.map((player) => {
    const isDealer = player.id === view.dealerId;
    const balance = view.balances[player.id] ?? 0;
    const count = view.handCounts[player.id] ?? 0;
    const badgeParts = [isDealer ? t.xiDachDealerBadge : `${balance} ${t.xiDachChipsUnit}`];
    if (count > 0) badgeParts.push(`${count}♠`);
    return {
      ...buildBaseSeatStripItem(player, view.activePlayerId, localPlayerId, badgeParts.join(' · ')),
      alertText: buildSeatAlert(view, player.id, byId.get(player.id)),
    };
  });
}

/** Build a descending chip leaderboard excluding the dealer seat for GameWinnerOverlay. */
export function buildXiDachLeaderboard(
  view: XiDachPlayerView,
  t: XiDachCopy,
): GameWinnerLeaderboardEntry[] {
  return [...view.players]
    .filter((p) => p.id !== view.dealerId)
    .sort((a, b) => (view.balances[b.id] ?? 0) - (view.balances[a.id] ?? 0))
    .map((p) => ({
      id: p.id,
      name: p.name,
      scoreText: `${view.balances[p.id] ?? 0} ${t.xiDachChipsUnit}`,
      highlight: view.winnerIds.includes(p.id),
    }));
}

/** Keep the currently selected chip denomination if affordable, else step down. */
export function pickAffordableXiDachChip(current: number, balance: number): number {
  if (current <= balance) return current;
  return (
    [...XI_DACH_CHIP_AMOUNTS].reverse().find((amount) => amount <= balance) ??
    XI_DACH_CHIP_AMOUNTS[0]
  );
}

/** Derive dealer visibility, cards, and evaluation for the dealer hand zone. */
export function getXiDachDealerZoneState(view: XiDachPlayerView, localPlayerId: string | null) {
  const isRevealed = view.phase === 'REVEALED' || view.phase === 'GAME_OVER';
  const showFaceUp = isRevealed || localPlayerId === view.dealerId;
  const cards = isRevealed ? (view.revealedHands?.[view.dealerId] ?? []) : view.myHand;
  const count = view.handCounts[view.dealerId] ?? 0;
  const evaluation = showFaceUp && cards.length > 0 ? evaluateXiDachHand(cards) : null;
  const name = view.players.find((p) => p.id === view.dealerId)?.name ?? '';
  return { showFaceUp, cards, count, evaluation, name };
}

/** Derive viewer-relative balances, phase flags, and hand evaluation for XiDachTableView. */
export function deriveXiDachTableMeta(view: XiDachPlayerView, localPlayerId: string | null) {
  const myBalance = localPlayerId ? (view.balances[localPlayerId] ?? 0) : 0;
  const myBet = localPlayerId ? (view.bets[localPlayerId] ?? 0) : 0;
  const isDealer = localPlayerId === view.dealerId;
  const isRevealed = view.phase === 'REVEALED' || view.phase === 'GAME_OVER';
  const myEval = view.myHand.length > 0 ? evaluateXiDachHand(view.myHand) : null;
  const isPendingBet = Boolean(localPlayerId && view.pendingBetIds.includes(localPlayerId));
  const isMyTurn = Boolean(localPlayerId && view.activePlayerId === localPlayerId);
  const winners = view.players
    .filter((p) => view.winnerIds.includes(p.id))
    .map((p) => p.name)
    .join(', ');
  return {
    myBalance,
    myBet,
    isDealer,
    isRevealed,
    myEval,
    isPendingBet,
    isMyTurn,
    showMyHand: !isDealer && myEval !== null && !isRevealed,
    winners,
  };
}
