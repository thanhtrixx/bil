import type { StandardCard } from '@bil/game-core';
import type { XiDachPlayerView } from '@bil/game-xi-dach';
import {
  type CardRankKey,
  type CardSuitKey,
  detectRecommendedQuality,
  XiDachStage3D,
  type XiDachStageCardRef,
  type XiDachStageSeat,
} from '@bil/scene-3d/tabletop';
import {
  GameCrestArt,
  GameWinnerOverlay,
  ImpactCallout,
  type SeatStripItem,
  UI_COPY,
} from '@bil/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadUserPreferences } from '../../../store/preferencesManager';
import { GameTableHeader } from '../../shared';
import { XiDachActionBar, type XiDachActionHandlers } from './XiDachActionBar';
import { XiDachDealerZone, XiDachMyHandZone, XiDachRevealedStrip } from './XiDachHands';
import {
  buildXiDachLeaderboard,
  buildXiDachSeatItems,
  deriveXiDachTableMeta,
  formatXiDachRank,
  getXiDachPhaseMeta,
  pickAffordableXiDachChip,
  XI_DACH_CHIP_AMOUNTS,
  type XiDachCopy,
  type XiDachLanguage,
} from './xiDachView';

const SPECIAL_RANKS = new Set(['xi_bang', 'xi_dach', 'ngu_linh', 'bust']);

/** Props for the festive 3D crimson-and-gold Xì Dách Tết tabletop view. */
export interface XiDachTableViewProps extends XiDachActionHandlers {
  language: XiDachLanguage;
  view: XiDachPlayerView;
  localPlayerId: string | null;
  isSpectator: boolean;
  isOnline: boolean;
  isHost: boolean;
  errorMessage?: string | null;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}

function toStageCardRef(card: StandardCard): XiDachStageCardRef {
  return {
    id: card.id,
    suit: card.suit as CardSuitKey,
    rank: card.rank as CardRankKey,
  };
}

function resolveSeatVisibleCards(
  view: XiDachPlayerView,
  playerId: string,
  localPlayerId: string | null,
  isRevealed: boolean,
): readonly XiDachStageCardRef[] | undefined {
  if (isRevealed) {
    const revealed = view.revealedHands?.[playerId];
    return revealed && revealed.length > 0 ? revealed.map(toStageCardRef) : undefined;
  }
  if (playerId === localPlayerId && view.myHand.length > 0) {
    return view.myHand.map(toStageCardRef);
  }
  return undefined;
}

function buildXiDachStageSeats(
  view: XiDachPlayerView,
  localPlayerId: string | null,
  isRevealed: boolean,
): XiDachStageSeat[] {
  const settlementById = new Map(view.lastSettlements.map((entry) => [entry.playerId, entry]));
  return view.players.map((player) => {
    const isDealer = player.id === view.dealerId;
    const isLocal = player.id === localPlayerId;
    const visibleCards = resolveSeatVisibleCards(view, player.id, localPlayerId, isRevealed);
    return {
      id: player.id,
      isDealer,
      isLocal,
      isActive: view.activePlayerId === player.id,
      betAmount: isDealer ? 0 : (view.bets[player.id] ?? 0),
      handCount: view.handCounts[player.id] ?? 0,
      visibleCards,
      settlementDelta: isRevealed ? settlementById.get(player.id)?.delta : undefined,
    };
  });
}

function estimateDeckRemaining(view: XiDachPlayerView): number {
  let dealt = 0;
  for (const count of Object.values(view.handCounts)) dealt += count;
  return Math.max(8, 52 - dealt);
}

function XiDachHeader({
  t,
  view,
  isSpectator,
  seats,
  onBackToLobby,
  onBackToPortal,
}: {
  t: XiDachCopy;
  view: XiDachPlayerView;
  isSpectator: boolean;
  seats: SeatStripItem[];
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}) {
  const phase = getXiDachPhaseMeta(view.phase, t);
  return (
    <div className="rounded-2xl border border-amber-300/25 bg-stone-950/60 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-md sm:px-3">
      <GameTableHeader
        crest={<GameCrestArt kind="xi-dach" className="h-6 w-6" />}
        title={t.xiDachTitle}
        roundText={`${t.xiDachRoundLabel} ${view.round}/${view.maxRounds}`}
        phaseLabel={view.phase !== 'GAME_OVER' ? phase.label : undefined}
        phaseToneClass={phase.tone}
        isSpectator={isSpectator}
        spectatorLabel={t.unoSpectatorBadge}
        backLobbyLabel={t.xiDachBackLobby}
        backPortalLabel={t.backToPortal}
        seatStripTestId="xi-dach-seat-strip"
        seats={seats}
        onBackToLobby={onBackToLobby}
        onBackToPortal={onBackToPortal}
      />
    </div>
  );
}

function useXiDachStageNonces(phase: XiDachPlayerView['phase']) {
  const [dealNonce, setDealNonce] = useState(0);
  const [revealNonce, setRevealNonce] = useState(0);
  const prevPhaseRef = useRef(phase);

  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    if (phase === 'PLAYER_TURNS' && prevPhase !== 'PLAYER_TURNS') {
      setDealNonce((n) => n + 1);
    }

    const isRevealPhase = phase === 'REVEALED' || phase === 'GAME_OVER';
    const wasRevealPhase = prevPhase === 'REVEALED' || prevPhase === 'GAME_OVER';
    if (isRevealPhase && !wasRevealPhase) setRevealNonce((n) => n + 1);
  }, [phase]);

  return { dealNonce, revealNonce };
}

/** Festive full-viewport 3D crimson-and-gold tabletop view for Xì Dách Tết. */
export function XiDachTableView(props: XiDachTableViewProps) {
  const { language, view, localPlayerId } = props;
  const t = UI_COPY[language];
  const quality = useMemo(() => loadUserPreferences().quality ?? detectRecommendedQuality(), []);
  const meta = deriveXiDachTableMeta(view, localPlayerId);
  const [selectedChip, setSelectedChip] = useState<number>(XI_DACH_CHIP_AMOUNTS[1]);
  const { dealNonce, revealNonce } = useXiDachStageNonces(view.phase);

  useEffect(() => {
    setSelectedChip((prev) => pickAffordableXiDachChip(prev, meta.myBalance));
  }, [meta.myBalance]);

  const stageSeats = useMemo(
    () => buildXiDachStageSeats(view, localPlayerId, meta.isRevealed),
    [view, localPlayerId, meta.isRevealed],
  );
  const deckRemaining = useMemo(() => estimateDeckRemaining(view), [view]);

  const mySpecialText =
    meta.isRevealed && meta.myEval && SPECIAL_RANKS.has(meta.myEval.rank)
      ? formatXiDachRank(meta.myEval, t)
      : null;
  const mySpecialTone = meta.myEval?.rank === 'bust' ? 'rose' : 'gold';

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#1b0606] text-amber-50">
      <div className="absolute inset-0">
        <XiDachStage3D
          quality={quality}
          phase={view.phase}
          seats={stageSeats}
          deckRemaining={deckRemaining}
          dealNonce={dealNonce}
          revealNonce={revealNonce}
          paused={view.phase === 'GAME_OVER'}
        />
      </div>

      <div className="pointer-events-none relative z-10 flex h-full w-full flex-col justify-between gap-1.5 p-2 sm:gap-2 sm:px-3.5 sm:py-2">
        <div className="flex flex-col items-center gap-1.5">
          <div className="pointer-events-auto w-full">
            <XiDachHeader
              t={t}
              view={view}
              isSpectator={props.isSpectator}
              seats={buildXiDachSeatItems(view, localPlayerId, t)}
              onBackToLobby={props.onBackToLobby}
              onBackToPortal={props.onBackToPortal}
            />
          </div>
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            <XiDachDealerZone t={t} view={view} localPlayerId={localPlayerId} />
            {props.errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300/60 bg-rose-950/85 px-3 py-1 text-xs font-bold text-rose-100 backdrop-blur-md"
              >
                {props.errorMessage}
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-col gap-1.5">
          {meta.showMyHand && meta.myEval && (
            <XiDachMyHandZone
              t={t}
              cards={view.myHand}
              evaluation={meta.myEval}
              myBet={meta.myBet}
            />
          )}
          {meta.isRevealed && <XiDachRevealedStrip view={view} t={t} />}
          <div className="rounded-2xl backdrop-blur-md">
            <XiDachActionBar
              t={t}
              phase={view.phase}
              isSpectator={props.isSpectator}
              isDealer={meta.isDealer}
              isPendingBet={meta.isPendingBet}
              isMyTurn={meta.isMyTurn}
              selectedChip={selectedChip}
              myBalance={meta.myBalance}
              myBet={meta.myBet}
              myEval={meta.myEval}
              onSelectChip={setSelectedChip}
              onPlaceBet={props.onPlaceBet}
              onClearBets={props.onClearBets}
              onLockBet={props.onLockBet}
              onHit={props.onHit}
              onStand={props.onStand}
              onRevealAll={props.onRevealAll}
              onNextRound={props.onNextRound}
            />
          </div>
        </div>
      </div>

      <ImpactCallout
        text={mySpecialText}
        triggerKey={`xd-${view.round}-${meta.myEval?.rank ?? 'none'}`}
        tone={mySpecialTone}
      />

      {view.phase === 'GAME_OVER' && (
        <GameWinnerOverlay
          theme="crimson"
          title={t.xiDachWinnerTitle}
          winnerName={meta.winners || t.xiDachTitle}
          subtitle={`${t.xiDachRoundLabel} ${view.round}/${view.maxRounds}`}
          leaderboard={buildXiDachLeaderboard(view, t)}
          canRestart={!props.isOnline || props.isHost}
          playAgainLabel={t.xiDachPlayAgain}
          backToLobbyLabel={t.xiDachBackLobby}
          playAgainTestId="xi-dach-play-again-btn"
          onPlayAgain={props.onPlayAgain}
          onBackToLobby={props.onBackToLobby}
        />
      )}
    </div>
  );
}
