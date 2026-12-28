import { soundEngine } from '@bil/audio';
import { BAU_CUA_MASCOTS, type BauCuaMascot, type BauCuaPlayerView } from '@bil/game-bau-cua';
import { BauCuaStage3D, detectRecommendedQuality } from '@bil/scene-3d/tabletop';
import {
  ChipAmountPicker,
  FlyLayerOverlay,
  GameButton,
  GameCrestArt,
  GameWinnerOverlay,
  ImpactCallout,
  type SeatStripItem,
  UI_COPY,
  useFlyLayer,
} from '@bil/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadUserPreferences } from '../../../store/preferencesManager';
import { GameTableHeader } from '../../shared';
import { BauCuaDiceTray, BauCuaQuickBetStrip } from './BauCuaOverlays';
import {
  BAU_CUA_CHIP_AMOUNTS,
  type BauCuaCopyDict,
  type BauCuaLanguage,
  buildBauCuaLeaderboard,
  buildBauCuaSeatItems,
  deriveBauCuaControls,
  formatSignedChips,
  getBauCuaMascotLabel,
  pickAffordableBauCuaChip,
  sumTableMascotBets,
} from './bauCuaView';

const DEFAULT_STAGE_DICE: readonly [BauCuaMascot, BauCuaMascot, BauCuaMascot] = [
  'bau',
  'cua',
  'tom',
];

/** Props for the festive 3D Bầu Cua Tôm Cá parlor tabletop view. */
export interface BauCuaTableViewProps {
  language: BauCuaLanguage;
  view: BauCuaPlayerView;
  localPlayerId: string | null;
  isSpectator: boolean;
  isOnline: boolean;
  isHost: boolean;
  errorMessage?: string | null;
  onPlaceBet: (mascot: BauCuaMascot, amount: number) => void;
  onClearBets: () => void;
  onLockBet: () => void;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}

function buildStageBetsByMascot(
  displayBets: BauCuaPlayerView['bets'],
): Partial<Record<BauCuaMascot, number>> {
  const result: Partial<Record<BauCuaMascot, number>> = {};
  for (const mascot of BAU_CUA_MASCOTS) {
    result[mascot] = sumTableMascotBets(displayBets, mascot);
  }
  return result;
}

function buildStageMascotLabels(t: BauCuaCopyDict): Record<BauCuaMascot, string> {
  return {
    bau: getBauCuaMascotLabel('bau', t),
    cua: getBauCuaMascotLabel('cua', t),
    tom: getBauCuaMascotLabel('tom', t),
    ca: getBauCuaMascotLabel('ca', t),
    ga: getBauCuaMascotLabel('ga', t),
    nai: getBauCuaMascotLabel('nai', t),
  };
}

function BauCuaHeader({
  t,
  view,
  isSpectator,
  seats,
  onBackToLobby,
  onBackToPortal,
}: {
  t: BauCuaCopyDict;
  view: BauCuaPlayerView;
  isSpectator: boolean;
  seats: SeatStripItem[];
  onBackToLobby: () => void;
  onBackToPortal?: () => void;
}) {
  const phaseLabel = view.phase === 'BETTING' ? t.bauCuaPhaseBetting : t.bauCuaPhaseRevealed;
  const phaseTone =
    view.phase === 'BETTING'
      ? 'border-amber-300/60 bg-amber-500/20 text-amber-200'
      : 'border-emerald-300/60 bg-emerald-500/20 text-emerald-200';
  return (
    <div className="rounded-2xl border border-amber-300/25 bg-stone-950/60 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-md sm:px-3">
      <GameTableHeader
        crest={<GameCrestArt kind="bau-cua" className="h-6 w-6" />}
        title={t.bauCuaTitle}
        roundText={`${t.bauCuaRoundLabel} ${view.round}/${view.maxRounds}`}
        phaseLabel={view.phase !== 'GAME_OVER' ? phaseLabel : undefined}
        phaseToneClass={phaseTone}
        isSpectator={isSpectator}
        spectatorLabel={t.unoSpectatorBadge}
        backLobbyLabel={t.bauCuaBackLobby}
        backPortalLabel={t.backToPortal}
        seatStripTestId="bau-cua-seat-strip"
        seats={seats}
        onBackToLobby={onBackToLobby}
        onBackToPortal={onBackToPortal}
      />
    </div>
  );
}

function BauCuaActionBar({
  t,
  effectiveChip,
  myBalance,
  myTotalBet,
  isBetting,
  isLocked,
  canBetNow,
  canClear,
  showNextRound,
  onSelectChip,
  onClearBets,
  onLockBet,
  onNextRound,
}: {
  t: BauCuaCopyDict;
  effectiveChip: number;
  myBalance: number;
  myTotalBet: number;
  isBetting: boolean;
  isLocked: boolean;
  canBetNow: boolean;
  canClear: boolean;
  showNextRound: boolean;
  onSelectChip: (amount: number) => void;
  onClearBets: () => void;
  onLockBet: () => void;
  onNextRound: () => void;
}) {
  const showAllInPill = myBalance > 0 && myBalance < BAU_CUA_CHIP_AMOUNTS[0];
  return (
    <footer
      data-testid="bau-cua-action-bar"
      className="flex w-full flex-wrap items-center justify-between gap-1.5 rounded-2xl border border-amber-300/35 bg-stone-950/76 px-2.5 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md sm:gap-2 sm:px-3"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <ChipAmountPicker
          amounts={BAU_CUA_CHIP_AMOUNTS}
          selectedAmount={effectiveChip}
          maxAmount={myBalance}
          disabled={!canBetNow}
          ariaLabel={t.bauCuaPlaceBet}
          onSelect={onSelectChip}
        />
        {showAllInPill && (
          <button
            type="button"
            disabled={!canBetNow}
            onClick={() => onSelectChip(myBalance)}
            className="game-chip border-amber-200 bg-gradient-to-b from-amber-300 to-orange-500 px-3 py-1 text-xs font-black text-red-950"
          >
            All-in ({myBalance})
          </button>
        )}
        <span className="text-xs font-extrabold text-amber-200 tabular-nums">
          {t.bauCuaTotalBet}: {myTotalBet} {t.bauCuaChipsUnit}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isLocked && isBetting && (
          <span className="text-xs font-bold text-amber-200/85">{t.bauCuaWaitingOthers}</span>
        )}
        <GameButton
          variant="rose"
          size="sm"
          data-testid="bau-cua-clear-btn"
          disabled={!canClear}
          onClick={onClearBets}
        >
          {t.bauCuaClearBets}
        </GameButton>
        <GameButton
          variant="gold"
          size="sm"
          data-testid="bau-cua-lock-btn"
          disabled={!canBetNow}
          onClick={onLockBet}
        >
          {isLocked ? t.bauCuaLockedBadge : t.bauCuaLockBet}
        </GameButton>
        {showNextRound && (
          <GameButton
            variant="emerald"
            size="sm"
            data-testid="bau-cua-next-round-btn"
            onClick={onNextRound}
          >
            {t.bauCuaNextRound}
          </GameButton>
        )}
      </div>
    </footer>
  );
}

function resolveBauCuaWinners(view: BauCuaPlayerView): readonly BauCuaMascot[] {
  if (view.phase === 'BETTING' || !view.lastDice) return [];
  return Array.from(new Set(view.lastDice));
}

function resolveBauCuaCallout(
  view: BauCuaPlayerView,
  localPlayerId: string | null,
  t: BauCuaCopyDict,
): string | null {
  const myDelta = localPlayerId ? (view.lastDeltas[localPlayerId] ?? 0) : 0;
  return view.phase === 'REVEALED' && myDelta > 0
    ? `${formatSignedChips(myDelta)} ${t.bauCuaChipsUnit}`
    : null;
}

/** Festive 3D deep-red and gold Tết parlor view for Bầu Cua Tôm Cá. */
export function BauCuaTableView(props: BauCuaTableViewProps) {
  const { view, localPlayerId, isSpectator } = props;
  const t = UI_COPY[props.language];
  const quality = useMemo(() => loadUserPreferences().quality ?? detectRecommendedQuality(), []);
  const [selectedChip, setSelectedChip] = useState<number>(100);
  const [shakeNonce, setShakeNonce] = useState<number>(0);
  const prevRoundRef = useRef<number | null>(null);
  const fly = useFlyLayer();
  const ctrl = deriveBauCuaControls(view, localPlayerId, isSpectator, selectedChip);
  const seats = buildBauCuaSeatItems({ view, localPlayerId, t });
  const winnerNames = view.players
    .filter((p) => view.winnerIds.includes(p.id))
    .map((p) => p.name)
    .join(', ');
  const calloutText = resolveBauCuaCallout(view, localPlayerId, t);

  const stagePhase = view.phase === 'BETTING' ? 'BETTING' : 'REVEALED';
  const stageDice = view.lastDice ?? DEFAULT_STAGE_DICE;
  const betsByMascot = useMemo(() => buildStageBetsByMascot(ctrl.displayBets), [ctrl.displayBets]);
  const mascotLabels = useMemo(() => buildStageMascotLabels(t), [t]);
  const winningMascots = useMemo(() => resolveBauCuaWinners(view), [view]);

  const handlePlaceWithFly = (mascot: BauCuaMascot) => {
    fly.triggerFly({
      from: 'bau-cua-action-bar',
      to: `bau-cua-mat-${mascot}`,
      kind: 'chip',
      label: `${ctrl.effectiveChip}`,
      tone: 'gold',
    });
    props.onPlaceBet(mascot, ctrl.effectiveChip);
  };

  const handleShakeBowl = () => {
    if (view.phase !== 'BETTING') return;
    soundEngine.play('diceRoll');
    setShakeNonce((n) => n + 1);
  };

  useEffect(() => {
    if (view.phase === 'BETTING' && prevRoundRef.current !== view.round) {
      prevRoundRef.current = view.round;
      setShakeNonce((n) => n + 1);
    }
  }, [view.phase, view.round]);

  useEffect(() => {
    if (ctrl.myBalance > 0 && selectedChip > ctrl.myBalance) {
      setSelectedChip(pickAffordableBauCuaChip(selectedChip, ctrl.myBalance));
    }
  }, [ctrl.myBalance, selectedChip]);

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#2b0907] text-amber-50">
      <div className="absolute inset-0">
        <BauCuaStage3D
          quality={quality}
          phase={stagePhase}
          dice={stageDice}
          betsByMascot={betsByMascot}
          winningMascots={winningMascots}
          labels={mascotLabels}
          canBet={ctrl.canPlaceChip}
          shakeNonce={shakeNonce}
          paused={view.phase === 'GAME_OVER'}
          onSelectMascot={handlePlaceWithFly}
          onRequestShake={handleShakeBowl}
        />
      </div>

      <div className="pointer-events-none relative z-10 flex h-full w-full flex-col justify-between gap-1.5 p-2 sm:gap-2 sm:px-3.5 sm:py-2">
        <div className="flex flex-col gap-1.5">
          <div className="pointer-events-auto">
            <BauCuaHeader
              t={t}
              view={view}
              isSpectator={isSpectator}
              seats={seats}
              onBackToLobby={props.onBackToLobby}
              onBackToPortal={props.onBackToPortal}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
            <div className="pointer-events-auto">
              <BauCuaDiceTray
                t={t}
                view={view}
                localPlayerId={localPlayerId}
                onShake={view.phase === 'BETTING' ? handleShakeBowl : undefined}
              />
            </div>
            {props.errorMessage && (
              <div
                role="alert"
                className="pointer-events-auto rounded-xl border border-rose-300/60 bg-rose-950/85 px-3 py-1 text-xs font-bold text-rose-100 backdrop-blur-md"
              >
                {props.errorMessage}
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-col gap-1">
          <BauCuaQuickBetStrip
            t={t}
            betsByMascot={betsByMascot}
            myBets={ctrl.myBets}
            lastDice={view.lastDice}
            isRevealed={ctrl.isRevealed}
            canClick={ctrl.canPlaceChip}
            onSelectMascot={handlePlaceWithFly}
          />

          <BauCuaActionBar
            t={t}
            effectiveChip={ctrl.effectiveChip}
            myBalance={ctrl.myBalance}
            myTotalBet={ctrl.myTotalBet}
            isBetting={view.phase === 'BETTING'}
            isLocked={ctrl.isLocked}
            canBetNow={ctrl.canBetNow}
            canClear={ctrl.canClear}
            showNextRound={ctrl.showNextRound}
            onSelectChip={setSelectedChip}
            onClearBets={props.onClearBets}
            onLockBet={props.onLockBet}
            onNextRound={props.onNextRound}
          />
        </div>
      </div>

      <FlyLayerOverlay items={fly.items} onDone={fly.handleDone} />
      <ImpactCallout
        text={calloutText}
        triggerKey={`bc-win-${view.round}-${view.lastDice?.join('-') ?? ''}`}
        tone="gold"
      />

      {view.phase === 'GAME_OVER' && (
        <GameWinnerOverlay
          theme="crimson"
          title={t.unoWinnerTitle}
          winnerName={winnerNames}
          leaderboard={buildBauCuaLeaderboard(view, t)}
          canRestart={!props.isOnline || props.isHost}
          playAgainLabel={t.unoPlayAgain}
          backToLobbyLabel={t.bauCuaBackLobby}
          playAgainTestId="bau-cua-play-again-btn"
          onPlayAgain={props.onPlayAgain}
          onBackToLobby={props.onBackToLobby}
        />
      )}
    </div>
  );
}
