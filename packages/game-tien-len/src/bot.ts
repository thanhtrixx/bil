import { type CardRank, getCurrentTurnPlayer, type StandardCard } from '@bil/game-core';
import {
  canBeatTienLenCombo,
  detectTienLenCombo,
  getTienLenRankStrength,
  sortTienLenCards,
  trickToTienLenCombo,
} from './combos';
import type { TienLenCombo, TienLenCommand, TienLenState } from './types';

function groupCardsByRank(sortedHand: readonly StandardCard[]): Map<CardRank, StandardCard[]> {
  const groups = new Map<CardRank, StandardCard[]>();
  for (const card of sortedHand) {
    const existing = groups.get(card.rank);
    if (existing) {
      existing.push(card);
    } else {
      groups.set(card.rank, [card]);
    }
  }
  return groups;
}

function getSortedNonTwoRanks(groups: ReadonlyMap<CardRank, StandardCard[]>, minCount: number) {
  return [...groups.entries()]
    .filter(([rank, cards]) => rank !== '2' && cards.length >= minCount)
    .sort((a, b) => getTienLenRankStrength(a[0]) - getTienLenRankStrength(b[0]));
}

function pushLowHighCombo(
  out: TienLenCombo[],
  prefix: readonly StandardCard[],
  tail: readonly StandardCard[],
  take: number,
): void {
  const low = detectTienLenCombo([...prefix, ...tail.slice(0, take)]);
  if (low) out.push(low);
  if (tail.length <= take) return;
  const high = detectTienLenCombo([...prefix, ...tail.slice(tail.length - take)]);
  if (high && (!low || high.power !== low.power)) out.push(high);
}

function findSameRankCombos(
  sortedHand: readonly StandardCard[],
  size: 1 | 2 | 3 | 4,
): TienLenCombo[] {
  const groups = groupCardsByRank(sortedHand);
  const combos: TienLenCombo[] = [];

  for (const group of groups.values()) {
    if (group.length >= size) pushLowHighCombo(combos, [], group, size);
  }
  return combos.sort((a, b) => a.power - b.power);
}

function buildRunSliceCandidates(
  entries: readonly (readonly [CardRank, StandardCard[]])[],
  startIdx: number,
  length: number,
  take: 1 | 2,
): TienLenCombo[] {
  const run = entries.slice(startIdx, startIdx + length);
  if (run.length < length) return [];
  for (let i = 1; i < run.length; i++) {
    if (getTienLenRankStrength(run[i]![0]) - getTienLenRankStrength(run[i - 1]![0]) !== 1) {
      return [];
    }
  }
  const baseCards = run.slice(0, -1).flatMap(([, cards]) => cards.slice(0, take));
  const result: TienLenCombo[] = [];
  pushLowHighCombo(result, baseCards, run[run.length - 1]![1], take);
  return result;
}

function findConsecutiveCombos(
  sortedHand: readonly StandardCard[],
  length: number,
  take: 1 | 2,
): TienLenCombo[] {
  const entries = getSortedNonTwoRanks(groupCardsByRank(sortedHand), take);
  const combos: TienLenCombo[] = [];
  for (let start = 0; start <= entries.length - length; start++) {
    combos.push(...buildRunSliceCandidates(entries, start, length, take));
  }
  return combos.sort((a, b) => a.power - b.power);
}

function findSameKindCandidates(sortedHand: readonly StandardCard[], prev: TienLenCombo) {
  if (prev.kind === 'straight') return findConsecutiveCombos(sortedHand, prev.length, 1);
  if (prev.kind === 'pair_run') return findConsecutiveCombos(sortedHand, prev.length, 2);
  return findSameRankCombos(sortedHand, prev.length as 1 | 2 | 3 | 4);
}

function findBombCandidates(sortedHand: readonly StandardCard[], prev: TienLenCombo) {
  const candidates = [
    ...findConsecutiveCombos(sortedHand, 3, 2),
    ...findSameRankCombos(sortedHand, 4),
    ...findConsecutiveCombos(sortedHand, 4, 2),
  ];
  return candidates.filter((combo) => canBeatTienLenCombo(prev, combo));
}

function findBestBeatingCombo(
  sortedHand: readonly StandardCard[],
  prev: TienLenCombo,
): TienLenCombo | null {
  const wholeHand = detectTienLenCombo(sortedHand);
  if (wholeHand && canBeatTienLenCombo(prev, wholeHand)) {
    return wholeHand;
  }
  const sameKindBeat = findSameKindCandidates(sortedHand, prev).find((c) =>
    canBeatTienLenCombo(prev, c),
  );
  if (sameKindBeat) return sameKindBeat;

  return findBombCandidates(sortedHand, prev)[0] ?? null;
}

function pickLowestLeadCards(
  sortedHand: readonly StandardCard[],
  requiredId: string | null,
): StandardCard[] {
  if (requiredId !== null) {
    const required = sortedHand.find((card) => card.id === requiredId);
    if (required) return [required];
  }
  return sortedHand.length > 0 ? [sortedHand[0]!] : [];
}

function toPlayCommand(playerId: string, cards: readonly StandardCard[]): TienLenCommand {
  return {
    type: 'PLAY_CARDS',
    playerId,
    cardIds: cards.map((card) => card.id),
  };
}

function chooseBotLeadCommand(
  state: TienLenState,
  botId: string,
  sortedHand: readonly StandardCard[],
): TienLenCommand {
  const requiredId = state.isFirstTurn ? state.requiredOpeningCardId : null;
  const wholeHand = detectTienLenCombo(sortedHand);
  const includesRequired = requiredId === null || sortedHand.some((c) => c.id === requiredId);
  if (wholeHand && includesRequired) {
    return toPlayCommand(botId, wholeHand.cards);
  }
  return toPlayCommand(botId, pickLowestLeadCards(sortedHand, requiredId));
}

/** Choose a deterministic legal Tiến Lên Miền Nam command for a bot player. */
export function chooseTienLenBotCommand(state: TienLenState, botId: string): TienLenCommand | null {
  if (state.winnerId !== null || getCurrentTurnPlayer(state.turnRing) !== botId) return null;
  const sortedHand = sortTienLenCards(state.hands[botId] ?? []);
  if (sortedHand.length === 0) return null;

  if (state.currentTrick === null) {
    return chooseBotLeadCommand(state, botId, sortedHand);
  }
  const beating = findBestBeatingCombo(sortedHand, trickToTienLenCombo(state.currentTrick));
  return beating ? toPlayCommand(botId, beating.cards) : { type: 'PASS', playerId: botId };
}

/** Choose a safe timeout command: PASS when following a trick, or lowest legal single when leading. */
export function chooseTienLenTimeoutCommand(
  state: TienLenState,
  playerId: string,
): TienLenCommand | null {
  if (state.winnerId !== null || getCurrentTurnPlayer(state.turnRing) !== playerId) return null;
  if (state.currentTrick !== null) {
    return { type: 'PASS', playerId };
  }
  const sortedHand = sortTienLenCards(state.hands[playerId] ?? []);
  if (sortedHand.length === 0) return null;
  const requiredId = state.isFirstTurn ? state.requiredOpeningCardId : null;
  return toPlayCommand(playerId, pickLowestLeadCards(sortedHand, requiredId));
}
