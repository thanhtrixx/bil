import type { ReactNode } from 'react';
import { GameButton } from './GameButton';
import { GameIcon } from './GameIcons';
import { ConfettiBurst, type TabletopFxTheme } from './TableEffects';

/** Leaderboard row displayed inside GameWinnerOverlay. */
export interface GameWinnerLeaderboardEntry {
  id: string;
  name: string;
  scoreText: string;
  highlight?: boolean;
}

/** Props for the reusable end-of-match celebration overlay shared across 2D games. */
export interface GameWinnerOverlayProps {
  title: string;
  winnerName: string;
  subtitle?: string;
  leaderboard?: ReadonlyArray<GameWinnerLeaderboardEntry>;
  children?: ReactNode;
  theme?: TabletopFxTheme;
  canRestart: boolean;
  playAgainLabel: string;
  backToLobbyLabel: string;
  playAgainTestId?: string;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

function WinnerLeaderboardList({ rows }: { rows: ReadonlyArray<GameWinnerLeaderboardEntry> }) {
  return (
    <div className="space-y-1.5 rounded-2xl border border-amber-300/20 bg-stone-950/60 p-3 text-left">
      {rows.map((row) => {
        const highlightClass = row.highlight
          ? 'border border-amber-300/45 bg-amber-400/15 px-2.5 py-1 text-amber-100'
          : 'px-2.5 py-1 text-amber-100/85';
        return (
          <div
            key={row.id}
            className={`flex items-center justify-between gap-3 rounded-xl text-xs font-bold ${highlightClass}`}
          >
            <span className="truncate">{row.name}</span>
            <span className="shrink-0 tabular-nums text-yellow-300">{row.scoreText}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Celebratory end-of-match overlay modal with confetti burst, winner headline, optional custom slot, and leaderboard. */
export function GameWinnerOverlay({
  title,
  winnerName,
  subtitle,
  leaderboard,
  children,
  theme = 'crimson',
  canRestart,
  playAgainLabel,
  backToLobbyLabel,
  playAgainTestId,
  onPlayAgain,
  onBackToLobby,
}: GameWinnerOverlayProps) {
  const hasLeaderboard = Boolean(leaderboard && leaderboard.length > 0);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm"
    >
      <ConfettiBurst theme={theme} />
      <div className="animate-winner-pop relative z-10 w-full max-w-md space-y-4 rounded-3xl border-2 border-yellow-300/80 bg-gradient-to-b from-red-950 via-stone-950 to-emerald-950 p-6 text-center shadow-[0_0_80px_rgba(250,204,21,0.38)]">
        <div className="animate-shimmer-sweep mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-yellow-200 bg-gradient-to-br from-amber-400 to-red-700 text-white shadow-lg">
          <GameIcon name="trophy" className="h-9 w-9 text-yellow-200" />
        </div>

        <div>
          <div className="text-xs font-black tracking-widest text-yellow-300 uppercase">
            {title}
          </div>
          <h2 className="mt-1 text-2xl font-black text-amber-50">{winnerName}</h2>
          {subtitle && <p className="mt-1 text-xs font-semibold text-amber-200/85">{subtitle}</p>}
        </div>

        {children}

        {hasLeaderboard && leaderboard && <WinnerLeaderboardList rows={leaderboard} />}

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {canRestart && (
            <GameButton
              variant="gold"
              size="md"
              data-testid={playAgainTestId}
              onClick={onPlayAgain}
            >
              {playAgainLabel}
            </GameButton>
          )}
          <GameButton variant="wood" size="md" onClick={onBackToLobby}>
            {backToLobbyLabel}
          </GameButton>
        </div>
      </div>
    </div>
  );
}
