import {
  LO_TO_MAX_BALL,
  LO_TO_NUMBERS_PER_ROW,
  type LoToPlayerInfo,
  type LoToPlayerView,
} from '@bil/game-lo-to';
import { detectRecommendedQuality, LoToStage3D } from '@bil/scene-3d/tabletop';
import {
  GameButton,
  GameCrestArt,
  type GameWinnerLeaderboardEntry,
  GameWinnerOverlay,
  ImpactCallout,
  type SeatStripItem,
  UI_COPY,
} from '@bil/ui';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { buildBaseSeatStripItem, GameTableHeader, resolveTabletopQuality } from '../../shared';
import { LoToTicketGrid } from './LoToTicketGrid';
import { getLoToBallStyle } from './loToView';

type TableLang = 'vi' | 'en';

/** Props for the main Lô Tô Hội Xuân 3D table view with rotary drum stage and 3x9 ticket grid. */
export interface LoToTableViewProps {
  language: TableLang;
  view: LoToPlayerView;
  localPlayerId: string | null;
  isSpectator: boolean;
  isOnline: boolean;
  isHost: boolean;
  roomCode?: string | null;
  seatConnections?: Readonly<Record<string, boolean>>;
  falseKinhPlayerName?: string | null;
  falseKinhKey?: number;
  errorMessage: string | null;
  onDrawNumber: () => void;
  onMarkNumber: (value: number) => void;
  onClaimKinh: () => void;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}

function getLoToSeatAlertText(
  playerId: string,
  best: number,
  winnerId: string | null,
  language: TableLang,
): string | undefined {
  if (winnerId === playerId) return 'KINH!';
  if (winnerId !== null) return undefined;
  if (best >= LO_TO_NUMBERS_PER_ROW) return 'KINH!';
  if (best === LO_TO_NUMBERS_PER_ROW - 1) return language === 'vi' ? 'Sát!' : 'HOT';
  return undefined;
}

function mapLoToPlayerToSeatItem(
  player: LoToPlayerInfo,
  view: LoToPlayerView,
  localPlayerId: string | null,
  language: TableLang,
  seatConnections?: Readonly<Record<string, boolean>>,
): SeatStripItem {
  const best = view.ticketSummaries[player.id]?.bestRowMatched ?? 0;
  return {
    ...buildBaseSeatStripItem(
      player,
      view.winnerId === null ? view.callerPlayerId : null,
      localPlayerId,
      `${best}/${LO_TO_NUMBERS_PER_ROW}`,
    ),
    connected: seatConnections?.[player.id] ?? true,
    alertText: getLoToSeatAlertText(player.id, best, view.winnerId, language),
  };
}

function buildLoToLeaderboard(view: LoToPlayerView): GameWinnerLeaderboardEntry[] {
  return [...view.players]
    .sort((a, b) => (view.scores[b.id] ?? 0) - (view.scores[a.id] ?? 0))
    .slice(0, 5)
    .map((player) => ({
      id: player.id,
      name: player.name,
      scoreText: `${view.scores[player.id] ?? 0} pt`,
      highlight: player.id === view.winnerId,
    }));
}

function LoToCompactStatusRibbon({
  language,
  view,
  callerName,
  isMyDrawTurn,
}: {
  language: TableLang;
  view: LoToPlayerView;
  callerName: string;
  isMyDrawTurn: boolean;
}) {
  const t = UI_COPY[language];
  const recentBalls = [...view.calledNumbers].slice(-6).reverse();
  const lastBallStyle =
    view.lastNumber !== null
      ? getLoToBallStyle(view.lastNumber)
      : 'from-red-900 to-stone-900 border-amber-300/35 text-amber-200/70';

  return (
    <div className="pointer-events-auto mx-auto flex w-full max-w-4xl items-center justify-between gap-2 rounded-2xl border border-amber-300/35 bg-stone-950/68 px-3 py-1.5 backdrop-blur-sm">
      <div className="flex shrink-0 items-center gap-2">
        <div
          key={view.lastNumber ?? 'none'}
          data-testid="lo-to-last-ball"
          className={`animate-ball-pop flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-gradient-to-br text-sm font-black tabular-nums shadow ${lastBallStyle}`}
        >
          {view.lastNumber ?? '—'}
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-[10px] font-bold text-amber-200/80 tabular-nums">
            {t.loToRemainingBalls}: {view.remainingCount}/{LO_TO_MAX_BALL}
          </span>
          <span
            className={`text-[10px] font-extrabold ${
              isMyDrawTurn ? 'text-yellow-300' : 'text-amber-100/80'
            }`}
          >
            {language === 'vi' ? 'Gọi:' : 'Caller:'} {callerName}
          </span>
        </div>
      </div>

      <div
        data-testid="lo-to-called-rail"
        className="flex min-w-0 items-center gap-1 overflow-x-auto"
      >
        {recentBalls.length === 0 ? (
          <span className="text-[10px] italic text-amber-100/60">
            {language === 'vi' ? 'Chưa gọi số…' : 'No numbers yet…'}
          </span>
        ) : (
          recentBalls.map((ball, idx) => (
            <span
              key={ball}
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-gradient-to-br text-[10px] font-black tabular-nums shadow ${getLoToBallStyle(ball)} ${
                idx === 0 ? 'ring-1 ring-yellow-200' : 'opacity-85'
              }`}
            >
              {ball}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

function LoToNotices({
  language,
  falseKinhPlayerName,
  errorMessage,
  allDrawn,
}: {
  language: TableLang;
  falseKinhPlayerName?: string | null;
  errorMessage: string | null;
  allDrawn: boolean;
}) {
  const t = UI_COPY[language];
  if (!falseKinhPlayerName && !errorMessage && !allDrawn) return null;
  return (
    <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col gap-1">
      {falseKinhPlayerName && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-rose-300/70 bg-rose-900/90 px-3 py-1 text-center text-xs font-black text-rose-50 shadow-lg"
        >
          {falseKinhPlayerName}: {t.loToWrongKinh}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300/60 bg-amber-950/90 px-3 py-1 text-center text-xs font-bold text-amber-100"
        >
          {errorMessage}
        </div>
      )}
      {allDrawn && (
        <div className="rounded-xl border border-emerald-300/50 bg-emerald-950/85 px-3 py-1 text-center text-xs font-bold text-emerald-100">
          {t.loToRoundComplete}
        </div>
      )}
    </div>
  );
}

function deriveLoToTableFlags(
  view: LoToPlayerView,
  localPlayerId: string | null,
  isSpectator: boolean,
) {
  const callerName = view.players.find((p) => p.id === view.callerPlayerId)?.name ?? '—';
  const winner = view.players.find((p) => p.id === view.winnerId);
  const isMyDrawTurn =
    !isSpectator && view.winnerId === null && view.callerPlayerId === localPlayerId;
  const canDraw = isMyDrawTurn && view.remainingCount > 0;
  const canClaim = !isSpectator && view.winnerId === null && view.calledNumbers.length > 0;
  const bestRow = localPlayerId ? (view.ticketSummaries[localPlayerId]?.bestRowMatched ?? 0) : 0;
  const anyHot = Object.values(view.ticketSummaries).some(
    (s) => s.bestRowMatched >= LO_TO_NUMBERS_PER_ROW - 1,
  );
  return { callerName, winner, isMyDrawTurn, canDraw, canClaim, bestRow, anyHot };
}

function useLoToStageNonces(winnerId: string | null, falseKinhKey: number) {
  const [wonNonce, setWonNonce] = useState(0);
  const prevWinnerRef = useRef<string | null>(winnerId);
  useEffect(() => {
    if (winnerId !== null && prevWinnerRef.current === null) {
      setWonNonce((n) => n + 1);
    }
    prevWinnerRef.current = winnerId;
  }, [winnerId]);
  return { wonNonce, falseKinhNonce: falseKinhKey };
}

function LoToTicketDock({
  view,
  t,
  flags,
  calledSet,
  markedSet,
  winningRowSet,
  isSpectator,
  onMarkNumber,
  onDrawNumber,
  onClaimKinh,
}: {
  view: LoToPlayerView;
  t: (typeof UI_COPY)[TableLang];
  flags: ReturnType<typeof deriveLoToTableFlags>;
  calledSet: ReadonlySet<number>;
  markedSet: ReadonlySet<number>;
  winningRowSet: ReadonlySet<number>;
  isSpectator: boolean;
  onMarkNumber: (value: number) => void;
  onDrawNumber: () => void;
  onClaimKinh: () => void;
}) {
  return (
    <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-1.5">
      {view.myTicket ? (
        <div className="rounded-2xl border border-amber-300/45 bg-stone-950/60 p-1 shadow-2xl backdrop-blur-sm">
          <LoToTicketGrid
            ticket={view.myTicket}
            calledSet={calledSet}
            markedSet={markedSet}
            winningRowSet={winningRowSet}
            hasWinner={view.winnerId !== null}
            manualMode={!view.config.autoMark}
            disabled={isSpectator || view.winnerId !== null}
            onMarkNumber={onMarkNumber}
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-300/35 bg-stone-950/70 px-4 py-3 text-center text-xs font-semibold text-amber-100/85 backdrop-blur-sm">
          {t.unoSpectatorBadge} — {t.loToSubtitle}
        </div>
      )}

      <footer className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-300/30 bg-red-950/80 px-3 py-2 shadow-lg backdrop-blur-md">
        <GameButton
          variant="emerald"
          size="md"
          pulse={flags.canDraw}
          disabled={!flags.canDraw}
          data-testid="lo-to-draw-btn"
          onClick={onDrawNumber}
          className="min-w-[144px]"
        >
          {t.loToDrawNumber}
        </GameButton>
        <GameButton
          variant="gold"
          size="md"
          pulse={flags.bestRow >= LO_TO_NUMBERS_PER_ROW && flags.canClaim}
          disabled={!flags.canClaim}
          data-testid="lo-to-claim-btn"
          onClick={onClaimKinh}
          className="min-w-[144px]"
        >
          {t.loToClaimKinh}
        </GameButton>
      </footer>
    </div>
  );
}

/** Full-viewport 3D Lô Tô Hội Xuân table view with rotary drum stage, hero ball, and compact 3x9 ticket dock. */
export function LoToTableView(props: LoToTableViewProps) {
  const { language, view, localPlayerId, isSpectator, isOnline, isHost } = props;
  const t = UI_COPY[language];
  const flags = deriveLoToTableFlags(view, localPlayerId, isSpectator);
  const quality = useMemo(() => resolveTabletopQuality(detectRecommendedQuality), []);
  const { wonNonce, falseKinhNonce } = useLoToStageNonces(view.winnerId, props.falseKinhKey ?? 0);
  const seatItems = view.players.map((p) =>
    mapLoToPlayerToSeatItem(p, view, localPlayerId, language, props.seatConnections),
  );
  const calledSet = useMemo(() => new Set(view.calledNumbers), [view.calledNumbers]);
  const markedSet = useMemo(() => new Set(view.myMarked), [view.myMarked]);
  const winningRowSet = useMemo(() => new Set(view.winningRow), [view.winningRow]);

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#1b0606] text-amber-50">
      <div className="absolute inset-0">
        <LoToStage3D
          quality={quality}
          lastNumber={view.lastNumber}
          calledNumbers={view.calledNumbers}
          remainingCount={view.remainingCount}
          isHot={flags.anyHot}
          winnerId={view.winnerId}
          winningRow={view.winningRow}
          falseKinhNonce={falseKinhNonce}
          wonNonce={wonNonce}
          canDraw={flags.canDraw}
          paused={view.winnerId !== null}
          onClickDrum={flags.canDraw ? props.onDrawNumber : undefined}
        />
      </div>

      <div className="pointer-events-none relative z-10 flex h-full w-full flex-col justify-between gap-2 p-2 sm:px-3.5 sm:py-2">
        <div className="flex flex-col gap-1.5">
          <div className="pointer-events-auto rounded-2xl border border-amber-300/25 bg-stone-950/70 px-2.5 py-1.5 backdrop-blur-md">
            <GameTableHeader
              crest={<GameCrestArt kind="lo-to" className="h-6 w-6" />}
              title={t.loToTitle}
              roundText={`${view.calledNumbers.length}/${LO_TO_MAX_BALL}`}
              roomCode={props.roomCode}
              isSpectator={isSpectator}
              spectatorLabel={t.unoSpectatorBadge}
              backLobbyLabel={t.loToBackLobby}
              backPortalLabel={t.backToPortal}
              seatStripTestId="lo-to-seat-strip"
              seats={seatItems}
              onBackToLobby={props.onBackToLobby}
              onBackToPortal={props.onBackToPortal}
            />
          </div>
          <LoToCompactStatusRibbon
            language={language}
            view={view}
            callerName={flags.callerName}
            isMyDrawTurn={flags.isMyDrawTurn}
          />
          <LoToNotices
            language={language}
            falseKinhPlayerName={props.falseKinhPlayerName}
            errorMessage={props.errorMessage}
            allDrawn={view.remainingCount === 0 && view.winnerId === null}
          />
        </div>

        <LoToTicketDock
          view={view}
          t={t}
          flags={flags}
          calledSet={calledSet}
          markedSet={markedSet}
          winningRowSet={winningRowSet}
          isSpectator={isSpectator}
          onMarkNumber={props.onMarkNumber}
          onDrawNumber={props.onDrawNumber}
          onClaimKinh={props.onClaimKinh}
        />
      </div>

      <ImpactCallout
        text={props.falseKinhPlayerName ? t.loToWrongKinh : null}
        triggerKey={`false-kinh-${props.falseKinhKey ?? 0}`}
        tone="rose"
      />

      {view.winnerId !== null && (
        <GameWinnerOverlay
          theme="crimson"
          title={t.loToWinnerBanner}
          winnerName={flags.winner?.name ?? '—'}
          leaderboard={buildLoToLeaderboard(view)}
          canRestart={!isOnline || isHost}
          playAgainLabel={t.loToPlayAgain}
          backToLobbyLabel={t.loToBackLobby}
          playAgainTestId="lo-to-play-again-btn"
          onPlayAgain={props.onPlayAgain}
          onBackToLobby={props.onBackToLobby}
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            {view.winningRow.map((num, idx) => (
              <span
                key={num}
                style={{ '--stagger-idx': idx } as CSSProperties}
                className={`animate-dice-tumble inline-flex h-11 w-11 items-center justify-center rounded-full border-2 bg-gradient-to-br text-sm font-black tabular-nums shadow ${getLoToBallStyle(num)}`}
              >
                {num}
              </span>
            ))}
          </div>
        </GameWinnerOverlay>
      )}
    </div>
  );
}
