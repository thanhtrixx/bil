import type { TienLenPlayerView } from '@bil/game-tien-len';
import {
  type CardRankKey,
  type CardSuitKey,
  detectRecommendedQuality,
  TienLenStage3D,
  type TienLenStageCardRef,
  type TienLenStageSeat,
} from '@bil/scene-3d/tabletop';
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
  toPlayingCardProps,
  useCardDragToPlay,
  useIsCompactViewport,
} from '../../shared';
import {
  buildTienLenLeaderboard,
  buildTienLenSeatItems,
  evaluateTienLenSelection,
  findTienLenRequiredCardLabel,
  formatTienLenComboSummary,
  TIEN_LEN_COMBO_LABELS,
  type TienLenLanguage,
} from './tienLenViewHelpers';

type HandCard = TienLenPlayerView['myHand'][number];
type StageCard = { id: string; suit: CardSuitKey; rank: CardRankKey };

/** Props for the 3D Tiến Lên Miền Nam tabletop view. */
export interface TienLenTableViewProps {
  language: TienLenLanguage;
  view: TienLenPlayerView;
  localPlayerId: string | null;
  isSpectator: boolean;
  isOnline: boolean;
  isHost: boolean;
  callout?: ActiveJuiceCallout | null;
  bombFlash?: boolean;
  errorMessage?: string | null;
  onPlayCards: (cardIds: string[]) => void;
  onPass: () => void;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}

function buildTienLenStageSeats(
  view: TienLenPlayerView,
  localId: string | null,
): TienLenStageSeat[] {
  const passed = new Set(view.passedIds);
  return view.players.map((p) => ({
    id: p.id,
    name: p.name,
    handCount: view.handCounts[p.id] ?? 0,
    isActive: view.activePlayerId === p.id,
    isLocal: p.id === localId,
    isPassed: passed.has(p.id),
  }));
}

function pruneSelection(prev: Set<string>, hand: readonly { id: string }[], won: boolean) {
  if (prev.size === 0 || won) return prev.size === 0 ? prev : new Set<string>();
  const ids = new Set(hand.map((c) => c.id));
  const next = new Set([...prev].filter((id) => ids.has(id)));
  return next.size === prev.size ? prev : next;
}

function toggleCardInSet(prev: Set<string>, cardId: string): Set<string> {
  const next = new Set(prev);
  if (!next.delete(cardId)) next.add(cardId);
  return next;
}

const trickCardKey = (view: TienLenPlayerView) =>
  view.currentTrick
    ? `${view.currentTrick.ownerId}:${view.currentTrick.cards.map((c) => c.id).join(',')}`
    : '';

function useTienLenStageNonces(view: TienLenPlayerView, bombFlash: boolean) {
  const [nonces, setNonces] = useState({ play: 0, bomb: 0, won: 0 });
  const prevRef = useRef({ trick: '', bomb: false, won: false });
  const trickKey = trickCardKey(view);
  const won = view.winnerId !== null;
  useEffect(() => {
    const p = prevRef.current;
    const dp = Number(Boolean(trickKey && trickKey !== p.trick));
    const db = Number(bombFlash && !p.bomb);
    const dw = Number(won && !p.won);
    prevRef.current = { trick: trickKey, bomb: bombFlash, won };
    if (dp || db || dw)
      setNonces((n) => ({ play: n.play + dp, bomb: n.bomb + db, won: n.won + dw }));
  }, [trickKey, bombFlash, won]);
  return nonces;
}

function useTienLenHandActions(
  view: TienLenPlayerView,
  isMyTurn: boolean,
  isSpectator: boolean,
  consumeSuppressedClick: () => boolean,
  onPlayCards: (ids: string[]) => void,
  onPass: () => void,
) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setSelectedIds((prev) => pruneSelection(prev, view.myHand, view.winnerId !== null));
  }, [view.myHand, view.winnerId]);

  const selectedCards = useMemo(
    () => view.myHand.filter((c) => selectedIds.has(c.id)),
    [view.myHand, selectedIds],
  );
  const evaluation = useMemo(
    () => evaluateTienLenSelection(view, selectedCards, isMyTurn),
    [view, selectedCards, isMyTurn],
  );
  const clear = () => setSelectedIds(new Set());
  const toggleCard = (cardId: string) => {
    if (isSpectator || consumeSuppressedClick()) return;
    setSelectedIds((prev) => toggleCardInSet(prev, cardId));
  };
  const play = () => {
    if (!evaluation.canPlay) return;
    clear();
    onPlayCards(selectedCards.map((c) => c.id));
  };
  const dragPlayCard = (card: HandCard, selected: boolean) => {
    if (selected && evaluation.canPlay) {
      play();
      return;
    }
    if (selected || selectedIds.size > 0) return;
    if (!evaluateTienLenSelection(view, [card], isMyTurn).canPlay) return;
    clear();
    onPlayCards([card.id]);
  };
  const pass = () => {
    if (!isMyTurn || !view.currentTrick) return;
    clear();
    onPass();
  };
  return { selectedIds, selectedCards, evaluation, clear, toggleCard, play, dragPlayCard, pass };
}

function TienLenTrickStatusBadge(
  p: Pick<TienLenTableViewProps, 'language' | 'view' | 'bombFlash' | 'errorMessage'> & {
    isMyTurn: boolean;
  },
) {
  const { language, view, isMyTurn, bombFlash, errorMessage } = p;
  const t = UI_COPY[language];
  const trick = view.currentTrick;
  const ownerName = trick
    ? (view.players.find((p) => p.id === trick.ownerId)?.name ?? trick.ownerId)
    : null;
  const reqLabel = findTienLenRequiredCardLabel(view);
  const turnTone = isMyTurn
    ? 'border-emerald-300/65 bg-emerald-500/25 text-emerald-100'
    : 'border-amber-200/30 bg-stone-900/75 text-amber-100/90';

  return (
    <div
      data-testid="tien-len-trick-area"
      className="pointer-events-auto mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-amber-300/28 bg-stone-950/62 px-3 py-1.5 text-xs shadow-[0_8px_24px_rgba(0,0,0,0.38)] backdrop-blur-md"
    >
      <span className={`rounded-full border px-2.5 py-0.5 font-extrabold ${turnTone}`}>
        {isMyTurn ? t.tienLenYourTurn : t.tienLenWaiting}
      </span>
      {reqLabel && (
        <span className="rounded-full border border-amber-300/65 bg-amber-500/20 px-2.5 py-0.5 font-black text-amber-200">
          {t.tienLenMustInclude}: {reqLabel}
        </span>
      )}
      <span className="rounded-full border border-amber-200/25 bg-stone-900/70 px-2.5 py-0.5 font-bold text-amber-100/90">
        {trick
          ? `${t.tienLenLastPlay}: ${TIEN_LEN_COMBO_LABELS[language][trick.kind]} · ${ownerName}`
          : t.tienLenNewTrick}
      </span>
      {bombFlash && (
        <span className="animate-pulse rounded-full border border-rose-300/75 bg-rose-600 px-2.5 py-0.5 font-black text-white shadow-lg">
          {t.tienLenBombCut}
        </span>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-full border border-rose-400/60 bg-rose-950/90 px-2.5 py-0.5 font-bold text-rose-100"
        >
          {errorMessage}
        </div>
      )}
    </div>
  );
}

function resolveTienLenCallout(p: TienLenTableViewProps) {
  const key = p.bombFlash
    ? `${p.view.currentTrick?.ownerId ?? ''}-${p.view.currentTrick?.cards.length ?? 0}`
    : 'idle';
  return resolveCalloutProps(
    p.callout,
    p.bombFlash ? UI_COPY[p.language].tienLenBombCut : null,
    key,
    'rose',
  );
}

function TienLenHandTray(
  p: Pick<TienLenTableViewProps, 'language' | 'view'> & {
    isMyTurn: boolean;
    isCompact: boolean;
    hand: ReturnType<typeof useTienLenHandActions>;
    dragHandlers: ReturnType<typeof useCardDragToPlay>['dragHandlers'];
  },
) {
  const { language, view, isMyTurn, isCompact, hand, dragHandlers } = p;
  const t = UI_COPY[language];
  const selectedCount = hand.selectedCards.length;
  const canPass = isMyTurn && view.currentTrick !== null;
  return (
    <footer className="pointer-events-auto space-y-1.5 rounded-2xl border border-amber-300/30 bg-stone-950/72 px-2.5 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="rounded-lg border border-amber-200/25 bg-stone-900/90 px-2 py-0.5 text-amber-200 tabular-nums">
            {selectedCount} {t.tienLenCardsUnit}
          </span>
          {hand.evaluation.combo && (
            <span className="rounded-lg border border-emerald-300/45 bg-emerald-950/80 px-2 py-0.5 text-emerald-200">
              {formatTienLenComboSummary(hand.evaluation.combo, language)}
            </span>
          )}
          {hand.evaluation.isBomb && (
            <span className="rounded-lg border border-rose-300/65 bg-rose-700 px-2 py-0.5 font-black text-white">
              {t.tienLenBombCut}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <GameButton variant="ghost" size="sm" disabled={!selectedCount} onClick={hand.clear}>
            {t.tienLenClearSelection}
          </GameButton>
          <GameButton
            variant="wood"
            size="sm"
            data-testid="tien-len-pass-btn"
            disabled={!canPass}
            onClick={hand.pass}
          >
            {t.tienLenPass}
          </GameButton>
          <GameButton
            variant="gold"
            size="sm"
            data-testid="tien-len-play-btn"
            disabled={!hand.evaluation.canPlay}
            onClick={hand.play}
          >
            {t.tienLenPlayCards}
          </GameButton>
        </div>
      </div>
      <div data-testid="tien-len-hand">
        <HandFan ariaLabel={t.tienLenTitle} emptyText="—" className="touch-pan-x">
          {view.myHand.map((card, idx) => {
            const cardProps = toPlayingCardProps(card);
            const selected = hand.selectedIds.has(card.id);
            const canDrag =
              isMyTurn &&
              (selected
                ? hand.evaluation.canPlay
                : selectedCount === 0 && evaluateTienLenSelection(view, [card], true).canPlay);
            return (
              <div
                key={card.id}
                className={`inline-flex shrink-0 ${selected ? 'relative z-20' : ''}`}
                {...dragHandlers(canDrag, () => hand.dragPlayCard(card, selected))}
              >
                <PlayingCard
                  {...cardProps}
                  size={isCompact ? 'sm' : 'md'}
                  dealIndex={idx}
                  selected={selected}
                  playable={isMyTurn && !selected}
                  testId={`tien-len-card-${card.id}`}
                  ariaLabel={cardProps.label}
                  onClick={() => hand.toggleCard(card.id)}
                />
              </div>
            );
          })}
        </HandFan>
      </div>
    </footer>
  );
}

/** Responsive 3D Tiến Lên Miền Nam tabletop view with hybrid HUD and drag-up-to-play hand. */
export function TienLenTableView(props: TienLenTableViewProps) {
  const { view, localPlayerId, isSpectator, language } = props;
  const t = UI_COPY[language];
  const quality = useMemo(() => resolveTabletopQuality(detectRecommendedQuality), []);
  const isCompact = useIsCompactViewport();
  const isMyTurn = !isSpectator && localPlayerId !== null && view.activePlayerId === localPlayerId;
  const nonces = useTienLenStageNonces(view, Boolean(props.bombFlash));
  const { dragHandlers, consumeSuppressedClick } = useCardDragToPlay(52);
  const hand = useTienLenHandActions(
    view,
    isMyTurn,
    isSpectator,
    consumeSuppressedClick,
    props.onPlayCards,
    props.onPass,
  );
  const stageSeats = useMemo(
    () => buildTienLenStageSeats(view, localPlayerId),
    [view, localPlayerId],
  );
  const trickCards = useMemo<TienLenStageCardRef[]>(
    () =>
      (view.currentTrick?.cards ?? []).map((c: StageCard) => ({
        id: c.id,
        suit: c.suit,
        rank: c.rank,
      })),
    [view.currentTrick?.cards],
  );
  const winnerName = view.players.find((p) => p.id === view.winnerId)?.name ?? view.winnerId ?? '';
  const calloutProps = resolveTienLenCallout(props);

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#061812] text-amber-50">
      <div className="absolute inset-0">
        <TienLenStage3D
          quality={quality}
          seats={stageSeats}
          trickCards={trickCards}
          trickOwnerId={view.currentTrick?.ownerId ?? null}
          playNonce={nonces.play}
          bombCutNonce={nonces.bomb}
          wonNonce={nonces.won}
          paused={view.winnerId !== null}
        />
      </div>
      <div
        className={`pointer-events-none relative z-10 flex h-full w-full flex-col justify-between gap-1.5 p-2 sm:gap-2 sm:px-3.5 sm:py-2 ${props.bombFlash ? 'animate-screen-shake' : ''}`}
      >
        <div className="flex flex-col gap-1.5">
          <div className="pointer-events-auto rounded-2xl border border-amber-300/25 bg-stone-950/60 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-md sm:px-3">
            <GameTableHeader
              crest={<GameCrestArt kind="tien-len" className="h-6 w-6" />}
              title={t.tienLenTitle}
              isSpectator={isSpectator}
              spectatorLabel={t.unoSpectatorBadge}
              backLobbyLabel={t.tienLenBackLobby}
              backPortalLabel={t.backToPortal}
              seatStripTestId="tien-len-seat-strip"
              seats={buildTienLenSeatItems(view, localPlayerId, language)}
              onBackToLobby={props.onBackToLobby}
              onBackToPortal={props.onBackToPortal}
            />
          </div>
          <TienLenTrickStatusBadge
            language={language}
            view={view}
            isMyTurn={isMyTurn}
            bombFlash={props.bombFlash}
            errorMessage={props.errorMessage}
          />
        </div>
        {!isSpectator && (
          <TienLenHandTray
            language={language}
            view={view}
            isMyTurn={isMyTurn}
            isCompact={isCompact}
            hand={hand}
            dragHandlers={dragHandlers}
          />
        )}
      </div>
      <ImpactCallout {...calloutProps} />
      {view.winnerId !== null && (
        <GameWinnerOverlay
          theme="emerald"
          title={t.tienLenWinnerTitle}
          winnerName={winnerName}
          leaderboard={buildTienLenLeaderboard(view)}
          canRestart={!props.isOnline || props.isHost}
          playAgainLabel={t.tienLenPlayAgain}
          backToLobbyLabel={t.tienLenBackLobby}
          playAgainTestId="tien-len-play-again-btn"
          onPlayAgain={() => {
            hand.clear();
            props.onPlayAgain();
          }}
          onBackToLobby={props.onBackToLobby}
        />
      )}
    </div>
  );
}
