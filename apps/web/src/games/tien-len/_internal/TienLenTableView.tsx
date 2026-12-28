import type { TienLenPlayerView } from '@bil/game-tien-len';
import {
  type CardRankKey,
  type CardSuitKey,
  detectRecommendedQuality,
  TienLenStage3D,
  type TienLenStageCardRef,
  type TienLenStageSeat,
} from '@bil/scene-3d/tabletop';
import { GameCrestArt, GameWinnerOverlay, ImpactCallout, UI_COPY } from '@bil/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type ActiveJuiceCallout,
  GameTableHeader,
  GameTableViewport,
  resolveCalloutProps,
  resolveTabletopQuality,
  useCardDragToPlay,
  useIsCompactViewport,
} from '../../shared';
import { TienLenHandSection, useTienLenHandActions } from './TienLenHandSection';
import {
  buildTienLenLeaderboard,
  buildTienLenSeatItems,
  findTienLenRequiredCardLabel,
  TIEN_LEN_COMBO_LABELS,
  type TienLenLanguage,
} from './tienLenViewHelpers';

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

function TienLenTrickStatusBadge(
  p: Pick<TienLenTableViewProps, 'language' | 'view' | 'bombFlash' | 'errorMessage'> & {
    isMyTurn: boolean;
  },
) {
  const { language, view, isMyTurn, bombFlash, errorMessage } = p;
  const t = UI_COPY[language];
  const trick = view.currentTrick;
  const ownerName = trick
    ? (view.players.find((pl) => pl.id === trick.ownerId)?.name ?? trick.ownerId)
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
    <GameTableViewport
      bgClass="bg-[#061812]"
      shaking={Boolean(props.bombFlash)}
      stage={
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
      }
      overlays={
        <>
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
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <GameTableHeader
          framed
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
        <TienLenTrickStatusBadge
          language={language}
          view={view}
          isMyTurn={isMyTurn}
          bombFlash={props.bombFlash}
          errorMessage={props.errorMessage}
        />
      </div>
      {!isSpectator && (
        <TienLenHandSection
          language={language}
          view={view}
          isMyTurn={isMyTurn}
          isCompact={isCompact}
          hand={hand}
          dragHandlers={dragHandlers}
        />
      )}
    </GameTableViewport>
  );
}
