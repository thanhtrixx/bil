import type { UnoCard, UnoColor, UnoPlayerView } from '@bil/game-uno';
import { detectRecommendedQuality, UnoStage3D } from '@bil/scene-3d/tabletop';
import {
  GameButton,
  GameCrestArt,
  GameWinnerOverlay,
  HandFan,
  ImpactCallout,
  PlayingCard,
  UI_COPY,
} from '@bil/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type ActiveJuiceCallout,
  GameTableHeader,
  resolveCalloutProps,
  resolveTabletopQuality,
  useCardDragToPlay,
  useIsCompactViewport,
} from '../../shared';
import { WildColorPicker } from './UnoOverlays';
import {
  buildSingleUnoSeatItem,
  buildUnoStageSeats,
  deriveUnoTurnFlags,
  getUnoCardDisplay,
  getUnoColorLabel,
  resolveUnoDrawBtnTone,
  resolveUnoNonceDeltas,
  resolveUnoTopBadgeStyle,
  toUnoStageCardRef,
  UNO_COLOR_STYLES,
  type UnoNonceSnapshot,
} from './unoCardView';

type Language = 'vi' | 'en';
type UnoCopy = (typeof UI_COPY)[Language];

/** Props for the responsive UNO 3D gameplay table view. */
export interface UnoTableViewProps {
  language: Language;
  view: UnoPlayerView;
  localPlayerId: string | null;
  isSpectator: boolean;
  isOnline: boolean;
  isHost: boolean;
  callout?: ActiveJuiceCallout | null;
  shaking?: boolean;
  confetti?: boolean;
  errorMessage?: string | null;
  onPlayCard: (cardId: string, chosenColor?: UnoColor) => void;
  onDrawCard: () => void;
  onPassTurn: () => void;
  onCallUno: () => void;
  onCatchUno: (targetPlayerId: string) => void;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}

function useUnoStageNonces(view: UnoPlayerView, confetti: boolean) {
  const [playNonce, setPlayNonce] = useState(0);
  const [drawNonce, setDrawNonce] = useState(0);
  const [burstNonce, setBurstNonce] = useState(0);
  const topId = view.topDiscard?.id ?? null;
  const prevRef = useRef<UnoNonceSnapshot>({
    initialized: false,
    topId,
    drawCount: view.drawPileCount,
    handLen: view.myHand.length,
    winnerId: view.winnerId,
    vulnerableId: view.unoVulnerablePlayerId,
    confetti,
  });

  useEffect(() => {
    const prev = prevRef.current;
    const next: UnoNonceSnapshot = {
      initialized: true,
      topId,
      drawCount: view.drawPileCount,
      handLen: view.myHand.length,
      winnerId: view.winnerId,
      vulnerableId: view.unoVulnerablePlayerId,
      confetti,
    };
    prevRef.current = next;
    if (!prev.initialized) return;
    const d = resolveUnoNonceDeltas(prev, next);
    if (d.play) setPlayNonce((n) => n + 1);
    if (d.draw) setDrawNonce((n) => n + 1);
    if (d.burst) setBurstNonce((n) => n + 1);
  }, [
    topId,
    view.drawPileCount,
    view.myHand.length,
    view.winnerId,
    view.unoVulnerablePlayerId,
    confetti,
  ]);

  return { playNonce, drawNonce, burstNonce };
}

function UnoStatusBanner({
  t,
  view,
  isMyTurn,
  errorMessage,
}: {
  t: UnoCopy;
  view: UnoPlayerView;
  isMyTurn: boolean;
  errorMessage?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <div className="flex items-center gap-1.5 rounded-full border border-amber-200/25 bg-stone-950/68 px-2.5 py-1 shadow-[0_6px_18px_rgba(0,0,0,0.35)] backdrop-blur-md">
        <span className="text-[11px] font-extrabold text-amber-100">
          {view.direction === 1 ? '↻' : '↺'}
        </span>
        <span
          data-testid="uno-active-color"
          className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase transition-colors ${UNO_COLOR_STYLES[view.activeColor]}`}
        >
          {getUnoColorLabel(view.activeColor, t)}
        </span>
        <span className="text-[11px] font-bold text-amber-100/85">
          {isMyTurn ? t.unoYourTurn : t.unoWaitingTurn}
        </span>
      </div>
      {view.pendingDrawCount > 0 && (
        <span className="animate-chip-toss rounded-full border border-rose-300/70 bg-rose-700/95 px-2.5 py-1 text-[11px] font-black text-white shadow-lg">
          {t.unoDrawStackBanner}: +{view.pendingDrawCount}
        </span>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="pointer-events-auto rounded-full border border-rose-400/60 bg-rose-950/85 px-3 py-1 text-[11px] font-bold text-rose-100 backdrop-blur-md"
        >
          {errorMessage}
        </div>
      )}
    </div>
  );
}

function UnoTopDiscardPill({ t, view }: { t: UnoCopy; view: UnoPlayerView }) {
  if (!view.topDiscard) return null;
  const topCard = getUnoCardDisplay(view.topDiscard);
  const badgeStyle = resolveUnoTopBadgeStyle(view.topDiscard);
  return (
    <div
      data-testid="uno-top-discard"
      title={`${topCard.tone} ${topCard.label}`}
      className="flex items-center gap-1.5 rounded-xl border border-amber-200/25 bg-stone-950/72 px-2 py-1 text-xs font-bold text-amber-50 backdrop-blur-md"
    >
      <span
        className={`inline-flex h-5 min-w-5 items-center justify-center rounded-md border px-1 text-[11px] font-black ${badgeStyle}`}
      >
        {topCard.label}
      </span>
      <span className="hidden text-[11px] text-amber-100/85 sm:inline">
        {topCard.sublabel ?? getUnoColorLabel(view.activeColor, t)}
      </span>
    </div>
  );
}

function UnoBottomToolbar(p: {
  t: UnoCopy;
  view: UnoPlayerView;
  canDraw: boolean;
  canCallUno: boolean;
  canPass: boolean;
  onDrawCard: () => void;
  onCallUno: () => void;
  onPassTurn: () => void;
}) {
  const { t, view, canDraw } = p;
  const drawTone = resolveUnoDrawBtnTone(canDraw, view.pendingDrawCount);
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="uno-draw-pile"
          aria-label={t.unoDrawPile}
          disabled={!canDraw}
          onClick={canDraw ? p.onDrawCard : undefined}
          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold backdrop-blur-md transition ${drawTone}`}
        >
          <span className="inline-flex h-5 w-3.5 items-center justify-center rounded-[3px] border border-amber-200/70 bg-gradient-to-br from-rose-700 to-stone-900 text-[8px] font-black text-amber-200">
            U
          </span>
          <span className="tabular-nums">
            {t.unoDrawPile} ({view.drawPileCount})
          </span>
        </button>
        <UnoTopDiscardPill t={t} view={view} />
      </div>
      <div className="flex items-center gap-1.5">
        {p.canCallUno && (
          <GameButton
            variant="gold"
            size="sm"
            pulse
            data-testid="uno-call-btn"
            onClick={p.onCallUno}
          >
            {t.unoCallUno}
          </GameButton>
        )}
        {p.canPass && (
          <GameButton variant="wood" size="sm" data-testid="uno-pass-btn" onClick={p.onPassTurn}>
            {t.unoPassTurn}
          </GameButton>
        )}
      </div>
    </div>
  );
}

function UnoHandTray(p: {
  t: UnoCopy;
  view: UnoPlayerView;
  isMyTurn: boolean;
  isCompact: boolean;
  playableSet: ReadonlySet<string>;
  dragHandlers: ReturnType<typeof useCardDragToPlay>['dragHandlers'];
  onCardDragPlay: (card: UnoCard) => void;
  onCardClick: (card: UnoCard) => void;
}) {
  const cardSize = p.isCompact ? 'sm' : 'md';
  return (
    <footer className="rounded-2xl border border-amber-200/20 bg-stone-950/68 px-2 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md sm:px-3 sm:py-2">
      <div data-testid="uno-hand">
        <HandFan ariaLabel={p.t.unoTitle} emptyText="—">
          {p.view.myHand.map((card, idx) => {
            const display = getUnoCardDisplay(card);
            const isPlayable = p.isMyTurn && p.playableSet.has(card.id);
            return (
              <div
                key={card.id}
                className={isPlayable ? 'shrink-0 touch-pan-x' : 'shrink-0'}
                {...p.dragHandlers(isPlayable, () => p.onCardDragPlay(card))}
              >
                <PlayingCard
                  label={display.label}
                  cornerLabel={display.cornerLabel}
                  sublabel={display.sublabel}
                  tone={display.tone}
                  size={cardSize}
                  dealIndex={idx}
                  playable={isPlayable}
                  disabled={p.isMyTurn && !isPlayable}
                  testId={`uno-card-${card.id}`}
                  ariaLabel={`${card.color} ${card.value}`}
                  onClick={() => p.onCardClick(card)}
                />
              </div>
            );
          })}
        </HandFan>
      </div>
    </footer>
  );
}

/** Responsive UNO 3D tabletop view layering a compact HUD over the full-viewport stage. */
export function UnoTableView(props: UnoTableViewProps) {
  const { view, localPlayerId, isSpectator, language } = props;
  const t = UI_COPY[language];
  const quality = useMemo(() => resolveTabletopQuality(detectRecommendedQuality), []);
  const isCompact = useIsCompactViewport();
  const { dragHandlers, consumeSuppressedClick } = useCardDragToPlay();
  const [pendingWildCardId, setPendingWildCardId] = useState<string | null>(null);
  const nonces = useUnoStageNonces(view, Boolean(props.confetti));

  const { isMyTurn, canCallUno, canDraw, canPass } = deriveUnoTurnFlags(
    view,
    localPlayerId,
    isSpectator,
  );
  const playableSet = new Set(view.playableCardIds);
  const seatItems = view.players.map((player) =>
    buildSingleUnoSeatItem(player, view, localPlayerId, isSpectator, t, props.onCatchUno),
  );
  const stageSeats = useMemo(() => buildUnoStageSeats(view, localPlayerId), [view, localPlayerId]);
  const stageTopDiscard = useMemo(
    () => (view.topDiscard ? toUnoStageCardRef(view.topDiscard) : null),
    [view.topDiscard],
  );
  const stageRecentDiscards = useMemo(
    () => view.recentDiscards.map(toUnoStageCardRef),
    [view.recentDiscards],
  );
  const winnerName = view.players.find((p) => p.id === view.winnerId)?.name ?? view.winnerId ?? '';
  const winnerScore = view.winnerId ? (view.scores[view.winnerId] ?? 0) : 0;

  const triggerCardPlay = (card: UnoCard) => {
    if (!isMyTurn || !playableSet.has(card.id)) return;
    if (card.color === 'wild') setPendingWildCardId(card.id);
    else props.onPlayCard(card.id);
  };
  const handleCardClick = (card: UnoCard) => {
    if (consumeSuppressedClick()) return;
    triggerCardPlay(card);
  };
  const handleDraw = () => canDraw && props.onDrawCard();
  const shakeClass = props.shaking ? 'animate-screen-shake' : '';

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#1a0d0b] text-amber-50">
      <div className="absolute inset-0">
        <UnoStage3D
          quality={quality}
          seats={stageSeats}
          drawPileCount={view.drawPileCount}
          topDiscard={stageTopDiscard}
          recentDiscards={stageRecentDiscards}
          activeColor={view.activeColor}
          direction={view.direction}
          pendingDrawCount={view.pendingDrawCount}
          canDraw={canDraw}
          playNonce={nonces.playNonce}
          drawNonce={nonces.drawNonce}
          burstNonce={nonces.burstNonce}
          paused={Boolean(view.winnerId)}
          onClickDrawPile={handleDraw}
        />
      </div>
      <div
        className={`pointer-events-none relative z-10 flex h-full w-full flex-col justify-between gap-1.5 p-2 sm:gap-2 sm:px-3.5 sm:py-2 ${shakeClass}`}
      >
        <div className="flex flex-col gap-1.5">
          <div className="pointer-events-auto rounded-2xl border border-amber-300/25 bg-stone-950/60 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-md sm:px-3">
            <GameTableHeader
              crest={<GameCrestArt kind="uno" className="h-6 w-6" />}
              title={t.unoTitle}
              isSpectator={isSpectator}
              spectatorLabel={t.unoSpectatorBadge}
              backLobbyLabel={t.unoBackLobby}
              backPortalLabel={t.backToPortal}
              seatStripTestId="uno-seat-strip"
              seats={seatItems}
              onBackToLobby={props.onBackToLobby}
              onBackToPortal={props.onBackToPortal}
            />
          </div>
          <UnoStatusBanner
            t={t}
            view={view}
            isMyTurn={isMyTurn}
            errorMessage={props.errorMessage}
          />
        </div>
        <div className="pointer-events-auto mx-auto flex w-full max-w-5xl flex-col gap-1.5">
          <UnoBottomToolbar
            t={t}
            view={view}
            canDraw={canDraw}
            canCallUno={canCallUno}
            canPass={canPass}
            onDrawCard={handleDraw}
            onCallUno={props.onCallUno}
            onPassTurn={props.onPassTurn}
          />
          {!isSpectator && (
            <UnoHandTray
              t={t}
              view={view}
              isMyTurn={isMyTurn}
              isCompact={isCompact}
              playableSet={playableSet}
              dragHandlers={dragHandlers}
              onCardDragPlay={triggerCardPlay}
              onCardClick={handleCardClick}
            />
          )}
        </div>
      </div>
      <ImpactCallout {...resolveCalloutProps(props.callout)} />
      {pendingWildCardId && (
        <WildColorPicker
          language={language}
          onCancel={() => setPendingWildCardId(null)}
          onPick={(color) => {
            const cardId = pendingWildCardId;
            setPendingWildCardId(null);
            props.onPlayCard(cardId, color);
          }}
        />
      )}
      {view.winnerId && (
        <GameWinnerOverlay
          theme="mahogany"
          title={t.unoWinnerTitle}
          winnerName={winnerName}
          subtitle={`+${winnerScore} pts`}
          canRestart={!props.isOnline || props.isHost}
          playAgainLabel={t.unoPlayAgain}
          backToLobbyLabel={t.unoBackLobby}
          playAgainTestId="uno-play-again-btn"
          onPlayAgain={props.onPlayAgain}
          onBackToLobby={props.onBackToLobby}
        />
      )}
    </div>
  );
}
