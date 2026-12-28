import { type QualityTier, toTokenKind } from '@bil/shared';
import { GameButton, PlayerSeatStrip, type SeatStripItem } from '@bil/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { loadUserPreferences } from '../../store/preferencesManager';

/** Build the shared SeatStripItem identity and turn-state fields for a multiplayer seat. */
export function buildBaseSeatStripItem(
  player: { id: string; name: string; avatar: string; color: string; isBot?: boolean },
  activePlayerId: string | null,
  localPlayerId: string | null,
  badgeText: string,
): SeatStripItem {
  return {
    id: player.id,
    name: player.name,
    avatar: toTokenKind(player.avatar),
    color: player.color,
    isActive: activePlayerId === player.id,
    isLocal: player.id === localPlayerId,
    isBot: player.isBot,
    badgeText,
  };
}

/** Return the saved user quality tier when set, otherwise invoke the provided detector fallback. */
export function resolveTabletopQuality(detectFallback: () => QualityTier): QualityTier {
  return loadUserPreferences().quality ?? detectFallback();
}

/** Track whether the viewport matches mobile card sizing (max-width: 639px). */
export function useIsCompactViewport(): boolean {
  const query = '(max-width: 639px)';
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true,
  );
  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.(query) : undefined;
    if (!mq) return;
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return compact;
}

/** Props for the shared tabletop header with title, round/phase pills, nav buttons, and seat strip. */
export interface GameTableHeaderProps {
  emoji?: string;
  crest?: ReactNode;
  title: string;
  roundText?: string;
  roomCode?: string | null;
  phaseLabel?: string;
  phaseToneClass?: string;
  isSpectator: boolean;
  spectatorLabel: string;
  backLobbyLabel: string;
  backPortalLabel: string;
  seatStripTestId: string;
  seats: readonly SeatStripItem[];
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}

/** Shared responsive header bar and seat strip used across festive multiplayer game tables. */
export function GameTableHeader({
  emoji,
  crest,
  title,
  roundText,
  roomCode,
  phaseLabel,
  phaseToneClass = 'border-amber-300/60 bg-amber-500/20 text-amber-200',
  isSpectator,
  spectatorLabel,
  backLobbyLabel,
  backPortalLabel,
  seatStripTestId,
  seats,
  onBackToLobby,
  onBackToPortal,
}: GameTableHeaderProps) {
  return (
    <header className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {crest ?? (
            <span className="text-2xl" aria-hidden="true">
              {emoji}
            </span>
          )}
          <h1 className="font-display text-xl font-black text-amber-300 sm:text-2xl">{title}</h1>
          {roundText && (
            <span className="rounded-full border border-amber-300/40 bg-red-950/80 px-2.5 py-0.5 text-xs font-black text-amber-100 tabular-nums">
              {roundText}
            </span>
          )}
          {roomCode && (
            <span className="rounded-full border border-amber-300/30 bg-stone-950/70 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-200">
              {roomCode}
            </span>
          )}
          {phaseLabel && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-black ${phaseToneClass}`}
            >
              {phaseLabel}
            </span>
          )}
          {isSpectator && (
            <span className="rounded-full border border-sky-300/50 bg-sky-950/80 px-2.5 py-0.5 text-[10px] font-black uppercase text-sky-200">
              {spectatorLabel}
            </span>
          )}
        </div>
        <nav className="flex items-center gap-2">
          <GameButton variant="wood" size="sm" onClick={onBackToLobby}>
            {backLobbyLabel}
          </GameButton>
          {onBackToPortal && (
            <GameButton
              variant="wood"
              size="sm"
              data-testid="back-portal-btn"
              onClick={onBackToPortal}
            >
              ← {backPortalLabel}
            </GameButton>
          )}
        </nav>
      </div>
      <div data-testid={seatStripTestId}>
        <PlayerSeatStrip seats={seats} />
      </div>
    </header>
  );
}
