import type { StandardCard } from '@bil/game-core';
import {
  canBeatTienLenCombo,
  detectTienLenCombo,
  isTienLenBombCut,
  type TienLenCombo,
  type TienLenComboKind,
  type TienLenPlayerView,
} from '@bil/game-tien-len';
import { toTokenKind } from '@bil/shared';
import { type GameWinnerLeaderboardEntry, type SeatStripItem, UI_COPY } from '@bil/ui';
import { toPlayingCardProps } from '../../shared';

/** Supported UI languages for the Tiến Lên Miền Nam client. */
export type TienLenLanguage = 'vi' | 'en';

/** Bilingual display labels for each Tiến Lên Miền Nam combination kind. */
export const TIEN_LEN_COMBO_LABELS: Record<TienLenLanguage, Record<TienLenComboKind, string>> = {
  vi: {
    single: 'Lá lẻ',
    pair: 'Đôi',
    triple: 'Sám cô',
    straight: 'Sảnh',
    quad: 'Tứ quý',
    pair_run: 'Đôi thông',
  },
  en: {
    single: 'Single',
    pair: 'Pair',
    triple: 'Triple',
    straight: 'Straight',
    quad: 'Quad',
    pair_run: 'Pair Run',
  },
};

/** Evaluation result describing whether the currently selected cards form a playable combo. */
export interface TienLenSelectionEval {
  combo: TienLenCombo | null;
  canPlay: boolean;
  isBomb: boolean;
}

/** Validate the player's selected cards against the active trick and opening card rule. */
export function evaluateTienLenSelection(
  view: TienLenPlayerView,
  selectedCards: readonly StandardCard[],
  isMyTurn: boolean,
): TienLenSelectionEval {
  if (selectedCards.length === 0) return { combo: null, canPlay: false, isBomb: false };
  const combo = detectTienLenCombo(selectedCards);
  if (!combo || !isMyTurn) return { combo, canPlay: false, isBomb: false };
  if (
    view.requiredOpeningCardId !== null &&
    !selectedCards.some((card) => card.id === view.requiredOpeningCardId)
  ) {
    return { combo, canPlay: false, isBomb: false };
  }
  if (!view.currentTrick) return { combo, canPlay: true, isBomb: false };
  const prev = detectTienLenCombo(view.currentTrick.cards);
  if (!prev) return { combo, canPlay: true, isBomb: false };
  return {
    combo,
    canPlay: canBeatTienLenCombo(prev, combo),
    isBomb: isTienLenBombCut(prev, combo),
  };
}

/** Format a concise bilingual summary string for a detected Tiến Lên combo. */
export function formatTienLenComboSummary(combo: TienLenCombo, language: TienLenLanguage): string {
  const name = TIEN_LEN_COMBO_LABELS[language][combo.kind];
  if (combo.kind === 'straight' || combo.kind === 'pair_run') {
    return `${name} (${combo.length})`;
  }
  return `${name} ${combo.rank}`;
}

/** Build PlayerSeatStrip entries with card counts, active-turn highlight, and passed alerts. */
export function buildTienLenSeatItems(
  view: TienLenPlayerView,
  localPlayerId: string | null,
  language: TienLenLanguage,
): SeatStripItem[] {
  const t = UI_COPY[language];
  const passed = new Set(view.passedIds);
  return view.players.map((player) => {
    const count = view.handCounts[player.id] ?? 0;
    const isPassed = passed.has(player.id);
    const isActive = view.activePlayerId === player.id;
    return {
      id: player.id,
      name: player.name,
      avatar: toTokenKind(player.avatar),
      color: player.color,
      isActive,
      isLocal: player.id === localPlayerId,
      isBot: player.isBot,
      badgeText: `${count} ${t.tienLenCardsUnit}`,
      alertText: isPassed ? t.tienLenPassedBadge : undefined,
    };
  });
}

/** Sort players descending by score for the Tiến Lên winner overlay leaderboard. */
export function buildTienLenLeaderboard(view: TienLenPlayerView): GameWinnerLeaderboardEntry[] {
  return [...view.players]
    .sort((a, b) => (view.scores[b.id] ?? 0) - (view.scores[a.id] ?? 0))
    .map((player) => ({
      id: player.id,
      name: player.name,
      scoreText: String(view.scores[player.id] ?? 0),
      highlight: player.id === view.winnerId,
    }));
}

/** Return the formatted card label for the required opening card on turn 1, if any. */
export function findTienLenRequiredCardLabel(view: TienLenPlayerView): string | null {
  if (!view.requiredOpeningCardId) return null;
  const found = view.myHand.find((card) => card.id === view.requiredOpeningCardId);
  return found ? toPlayingCardProps(found).label : view.requiredOpeningCardId;
}
