import {
  type BoardConfig,
  calculateNetWorth,
  type GameState,
  type Language,
  type PlayerState,
} from '@bil/engine';
import type { ReactNode } from 'react';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, TokenIcon } from '../../primitives';
import { ModalDialog } from '../ModalDialog';

interface RankedPlayerEntry {
  player: PlayerState;
  netWorth: number;
  rentCollected: number;
  ownedCount: number;
  rank: number;
}

const PODIUM_STYLES = {
  1: {
    ring: 'border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.45)]',
    pedestal:
      'h-14 border-amber-300/60 bg-gradient-to-b from-amber-400/35 via-amber-700/30 to-[#1f150c]',
    badge: 'text-amber-300',
  },
  2: {
    ring: 'border-stone-300 shadow-[0_0_16px_rgba(214,211,209,0.25)]',
    pedestal:
      'h-10 border-stone-300/45 bg-gradient-to-b from-stone-300/25 via-stone-600/20 to-[#1b1512]',
    badge: 'text-stone-200',
  },
  3: {
    ring: 'border-orange-400/80 shadow-[0_0_16px_rgba(251,146,60,0.25)]',
    pedestal:
      'h-8 border-orange-400/45 bg-gradient-to-b from-orange-500/25 via-orange-900/25 to-[#1b1512]',
    badge: 'text-orange-300',
  },
} as const;

function computeRankedPlayers(gameState: GameState): RankedPlayerEntry[] {
  return [...gameState.players]
    .map((p) => ({
      player: p,
      netWorth: calculateNetWorth(gameState, p.id),
      rentCollected: gameState.stats.rentCollectedByPlayer[p.id] ?? 0,
      ownedCount: Object.values(gameState.properties).filter((o) => o.ownerId === p.id).length,
      rank: 0,
    }))
    .sort((a, b) => {
      if (a.player.bankrupt !== b.player.bankrupt) return a.player.bankrupt ? 1 : -1;
      if (b.netWorth !== a.netWorth) return b.netWorth - a.netWorth;
      return b.player.cash - a.player.cash;
    })
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

function findTopEarningTile(gameState: GameState): { tileIndex: number; amount: number } | null {
  let topTile: { tileIndex: number; amount: number } | null = null;
  for (const [idxStr, amt] of Object.entries(gameState.stats.rentEarnedByTile)) {
    if (amt > 0 && (!topTile || amt > topTile.amount)) {
      topTile = { tileIndex: Number(idxStr), amount: amt };
    }
  }
  return topTile;
}

function findRentKing(entries: RankedPlayerEntry[]): RankedPlayerEntry | null {
  let best: RankedPlayerEntry | null = null;
  for (const entry of entries) {
    if (entry.rentCollected > 0 && (!best || entry.rentCollected > best.rentCollected)) {
      best = entry;
    }
  }
  return best;
}

function VictoryPodium({
  topEntries,
  currencySymbol,
}: {
  topEntries: RankedPlayerEntry[];
  currencySymbol: string;
}) {
  const ordered =
    topEntries.length >= 3 ? [topEntries[1]!, topEntries[0]!, topEntries[2]!] : topEntries;

  return (
    <div className="flex items-end justify-center gap-3 px-2 pt-1.5">
      {ordered.map((entry) => {
        const style = PODIUM_STYLES[entry.rank as 1 | 2 | 3] ?? PODIUM_STYLES[3];
        const isFirst = entry.rank === 1;
        return (
          <div
            key={entry.player.id}
            className="flex w-28 flex-col items-center text-center sm:w-32"
          >
            {isFirst && <GameIcon name="crown" className="mb-0.5 h-4 w-4 text-amber-300" />}
            <span
              className={`inline-flex items-center justify-center rounded-full border-2 text-white ${
                isFirst ? 'h-10 w-10' : 'h-9 w-9'
              } ${style.ring}`}
              style={{ backgroundColor: entry.player.color }}
            >
              <TokenIcon token={entry.player.token} className={isFirst ? 'h-5 w-5' : 'h-4 w-4'} />
            </span>
            <div className="game-font-display mt-1 w-full truncate text-xs font-extrabold text-amber-50 sm:text-sm">
              {entry.player.name}
            </div>
            <div className={`text-[11px] font-bold tabular-nums ${style.badge}`}>
              {currencySymbol}
              {entry.netWorth.toLocaleString()}
            </div>
            <div
              className={`mt-1.5 flex w-full items-start justify-center rounded-t-xl border-x border-t pt-1 ${style.pedestal}`}
            >
              <span className={`game-font-display text-base font-extrabold ${style.badge}`}>
                #{entry.rank}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AwardPlaque({
  icon,
  title,
  subtitle,
  value,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  value: string;
}) {
  return (
    <div className="game-panel-inset rounded-xl border border-amber-400/20 px-3 py-2 text-xs">
      <div className="flex items-center gap-1.5 font-bold text-amber-300">
        {icon}
        <span>{title}</span>
      </div>
      <div className="mt-0.5 text-[10px] tracking-wide text-amber-200/60 uppercase">{subtitle}</div>
      <div className="game-font-display mt-0.5 truncate text-sm font-extrabold text-amber-50 tabular-nums">
        {value}
      </div>
    </div>
  );
}

/** Victory podium and match awards showcase displayed when a game concludes. */
export function HudGameOverModal({
  open,
  gameState,
  board,
  language,
  onViewBoard,
  onPlayAgain,
  onRematch,
}: {
  open: boolean;
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  onViewBoard: () => void;
  onPlayAgain: () => void;
  onRematch?: () => void;
}) {
  const t = useT(language);
  const winner = gameState.winnerId
    ? gameState.players.find((p) => p.id === gameState.winnerId)
    : null;
  const rankedPlayers = computeRankedPlayers(gameState);
  const topTileEntry = findTopEarningTile(gameState);
  const topPropertyName = topTileEntry ? board.tiles[topTileEntry.tileIndex]?.name[language] : null;
  const rentKing = findRentKing(rankedPlayers);

  return (
    <ModalDialog open={open} title={t.gameOver} dismissible={false} maxWidthClass="max-w-2xl">
      <div className="space-y-3">
        <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-b from-amber-500/18 via-[#261b13] to-[#17110d] px-4 pt-2">
          <div className="flex items-center justify-center gap-2 text-center">
            <GameIcon name="trophy" className="h-4 w-4 text-amber-300" />
            <span className="game-font-display text-base font-extrabold text-amber-300">
              {t.winner}: {winner?.name ?? '—'}
            </span>
          </div>
          <VictoryPodium
            topEntries={rankedPlayers.slice(0, 3)}
            currencySymbol={board.currencySymbol}
          />
        </div>

        <div>
          <div className="mb-1.5 text-[11px] font-bold tracking-[0.14em] text-amber-300/80 uppercase">
            {t.rankedLeaderboard}
          </div>
          <div className="space-y-1">
            {rankedPlayers.map(({ player, netWorth, rentCollected, ownedCount, rank }) => (
              <div
                key={player.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs ${
                  player.id === gameState.winnerId
                    ? 'border-amber-400/65 bg-amber-500/14 shadow-[0_0_14px_rgba(251,191,36,0.18)]'
                    : 'game-panel-inset border-amber-400/15'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="game-font-display w-5 font-extrabold text-amber-300 tabular-nums">
                    #{rank}
                  </span>
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-200/50 text-white"
                    style={{ backgroundColor: player.color }}
                  >
                    <TokenIcon token={player.token} className="h-3 w-3" />
                  </span>
                  <span className="font-bold text-amber-50">{player.name}</span>
                  {player.bankrupt && (
                    <span className="rounded border border-rose-400/50 bg-rose-950/70 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                      {t.bankruptBadge}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-amber-100/80 tabular-nums">
                  <span>
                    {ownedCount} {t.propertiesCount}
                  </span>
                  <span>
                    {t.rentCollectedLabel}:{' '}
                    <strong className="text-sky-300">
                      {board.currencySymbol}
                      {rentCollected}
                    </strong>
                  </span>
                  <span>
                    {t.netWorth}:{' '}
                    <strong className="text-emerald-300">
                      {board.currencySymbol}
                      {netWorth.toLocaleString()}
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <AwardPlaque
            icon={<GameIcon name="sparkle" className="h-3.5 w-3.5" />}
            title={t.awardTopTile}
            subtitle={t.topPropertyLabel}
            value={
              topPropertyName && topTileEntry
                ? `${topPropertyName} (${board.currencySymbol}${topTileEntry.amount})`
                : t.noData
            }
          />
          <AwardPlaque
            icon={<GameIcon name="dice" className="h-3.5 w-3.5" />}
            title={t.awardTurns}
            subtitle={t.totalTurnsLabel}
            value={String(gameState.turnNumber)}
          />
          <AwardPlaque
            icon={<GameIcon name="crown" className="h-3.5 w-3.5" />}
            title={t.awardRentKing}
            subtitle={t.rentCollectedLabel}
            value={
              rentKing
                ? `${rentKing.player.name} (${board.currencySymbol}${rentKing.rentCollected})`
                : t.noData
            }
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-amber-400/15 pt-2.5">
          <GameButton variant="wood" size="md" onClick={onViewBoard}>
            <GameIcon name="map" className="h-4 w-4" />
            <span>{t.viewBoard}</span>
          </GameButton>
          {onRematch && (
            <GameButton variant="gold" size="md" data-testid="rematch-btn" onClick={onRematch}>
              <GameIcon name="dice" className="h-4 w-4" />
              <span>{t.quickRematchBtn}</span>
            </GameButton>
          )}
          <GameButton variant={onRematch ? 'wood' : 'gold'} size="md" onClick={onPlayAgain}>
            <GameIcon name="trophy" className="h-4 w-4" />
            <span>{t.playAgain}</span>
          </GameButton>
        </div>
      </div>
    </ModalDialog>
  );
}
