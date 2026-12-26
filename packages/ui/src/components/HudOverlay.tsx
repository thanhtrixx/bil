import {
  type DomainEvent,
  type GameCommand,
  type GameState,
  getBoardConfig,
  getBuildableTiles,
  getLegalCommandTypes,
  type Language,
} from '@bil/engine';
import type { AnimationSpeed, QualityTier } from '@bil/shared';
import { useMemo } from 'react';
import { useT } from '../i18n/translations';
import { GameIcon } from '../primitives';
import type { ActiveBanner, ActiveCardOverlay, BotChatterBubble, OnlineHudContext } from '../types';
import { HudActionDock } from './_internal/HudActionDock';
import {
  getLatestEventText,
  getWaitingLabel,
  OnlineHudStatusStrip,
  TurnChangeRibbon,
} from './_internal/HudChromeParts';
import { HudModalsLayer } from './_internal/HudModalsLayer';
import { HudPlayerRoster, HudToolbar } from './_internal/HudTopBar';
import { IncomingTradeToast } from './_internal/IncomingTradeToast';
import { PassAndPlayGatePrompt } from './_internal/OnlineHudParts';
import type { CommandDispatch } from './_internal/propertyActions';
import {
  canPlayerConcede,
  computeHudOverlayFlags,
  computePassAndPlayTurnKey,
  getActingPlayer,
  getLastRejectedPrefill,
  resolveToggleModal,
  useAutoEndTurnCountdown,
  useHudModalState,
  useHudSideEffects,
  useTurnChangeRibbon,
} from './_internal/useHudDerivedState';
import { useHudKeyboardShortcuts } from './_internal/useHudKeyboardShortcuts';
import { EventBanner } from './EventBanner';
import { TileInspectorCard } from './TileInspectorCard';

/** Optional UI sound cue identifiers emitted by HUD interactions. */
export type HudSoundCue = 'uiClick' | 'panelOpen' | 'turnChime';

/** Props for the primary in-game HUD overlay layer. */
export interface HudOverlayProps {
  gameState: GameState;
  language: Language;
  quality: QualityTier;
  muted: boolean;
  speed: AnimationSpeed;
  selectedTileIndex: number | null;
  recentEvents: readonly DomainEvent[];
  isAnimating: boolean;
  activeCard?: ActiveCardOverlay;
  activeBanner?: ActiveBanner;
  botChatter?: BotChatterBubble;
  onSelectTile: (idx: number | null) => void;
  onDispatch: CommandDispatch;
  onToggleLanguage: () => void;
  onChangeQuality: (q: QualityTier) => void;
  onCycleCamera: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onDismissCard?: () => void;
  onQuickSave?: () => void;
  onOpenSaveLoad?: () => void;
  onOpenSettings?: () => void;
  onModalOpenChange?: (open: boolean) => void;
  onHighlightTiles?: (indices: number[]) => void;
  onDiceHighlightsChange?: (highlights: { danger: number[]; opportunity: number[] }) => void;
  onFocusTile?: (tileIndex: number) => void;
  onDispatchBatch?: (cmds: readonly GameCommand[]) => void;
  canUndo?: boolean;
  onUndo?: () => void;
  autoEndTurn?: boolean;
  nonBlockingTrades?: boolean;
  showDiceRangePreview?: boolean;
  passAndPlayGate?: boolean;
  online?: OnlineHudContext | null;
  onRematch?: () => void;
  onFastResolveBotAuction?: () => void;
  onToggleDiceRangePreview?: () => void;
  onUiSound?: (id: HudSoundCue) => void;
  onBackToLobby: () => void;
}

/** In-game HUD overlay wiring top bar, player plaques, action console, event ticker, and game modals. */
export function HudOverlay(props: HudOverlayProps) {
  const {
    gameState,
    language,
    speed,
    selectedTileIndex,
    recentEvents,
    activeBanner = null,
    botChatter = null,
    canUndo = false,
    showDiceRangePreview = false,
    online = null,
    onSelectTile,
    onDispatch,
    onUiSound,
    onBackToLobby,
  } = props;

  const t = useT(language);
  const m = useHudModalState(gameState.pendingTrade);
  const board = getBoardConfig(gameState.mapId);
  const { activePlayer, actingPlayer } = getActingPlayer(gameState);
  const localPlayerId = online?.localPlayerId ?? actingPlayer.id;
  const legal = useMemo(
    () => new Set(getLegalCommandTypes(gameState, actingPlayer.id)),
    [gameState, actingPlayer.id],
  );

  const passAndPlay = computePassAndPlayTurnKey(props, activePlayer, m.ackTurnKey);
  const currentTile = board.tiles[activePlayer.position];
  const buildableCount = actingPlayer.isBot
    ? 0
    : getBuildableTiles(gameState, localPlayerId).length;
  const turnPhaseKey = `${gameState.turnNumber}:${gameState.phase}:${actingPlayer.id}`;

  const flags = computeHudOverlayFlags(props, m, {
    actingPlayer,
    needsPassAndPlayAck: passAndPlay.needsAck,
    legal,
    turnPhaseKey,
    buildableCount,
  });

  useHudSideEffects(props, board, actingPlayer.id, m.portfolioPlayerId, flags);
  const turnRibbon = useTurnChangeRibbon(gameState, activePlayer, onUiSound);
  const autoEndTurnSecondsLeft = useAutoEndTurnCountdown(
    flags.autoEndEligible,
    actingPlayer.id,
    onDispatch,
  );
  const lastRejectedPrefill = useMemo(
    () => getLastRejectedPrefill(recentEvents, actingPlayer.id),
    [recentEvents, actingPlayer.id],
  );

  useHudKeyboardShortcuts({
    activeToggleModal: resolveToggleModal(m),
    isBlockingModalOpen: flags.isBlockingModalOpen,
    canHumanAct: flags.canHumanAct,
    canManageProps: flags.canManageProps,
    canUndo,
    selectedTileIndex,
    playerIds: gameState.players.map((p) => p.id),
    legal,
    actingPlayerId: actingPlayer.id,
    onDispatch,
    onToggleLog: () => m.toggle('showLogDrawer'),
    onToggleRules: () => m.toggle('showRulesModal'),
    onToggleProps: () => m.toggle('showPropsModal'),
    onOpenTrade: () => m.patch({ showTradeModal: true }),
    onSelectPlayer: (portfolioPlayerId) => m.patch({ portfolioPlayerId }),
    onClearSelectedTile: () => onSelectTile(null),
    onCycleCamera: props.onCycleCamera,
    onCycleSpeed: props.onCycleSpeed,
    onToggleMute: props.onToggleMute,
    onQuickSave: props.onQuickSave,
    onUndo: props.onUndo,
  });

  const latestEventText = useMemo(
    () => getLatestEventText(recentEvents, gameState, language, t.expandLog),
    [recentEvents, gameState, language, t.expandLog],
  );
  const canProposeTrade = flags.canHumanAct && legal.has('PROPOSE_TRADE');
  const requestBackToLobby = () =>
    gameState.phase === 'GAME_OVER' ? onBackToLobby() : m.patch({ confirmAction: 'backToLobby' });

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      <EventBanner banner={activeBanner} />
      <TurnChangeRibbon ribbon={turnRibbon} language={language} />

      <div className="flex flex-wrap items-start justify-between gap-2">
        <HudPlayerRoster
          gameState={gameState}
          language={language}
          onSelectPlayer={(portfolioPlayerId) => m.patch({ portfolioPlayerId })}
          onUiSound={onUiSound}
        />
        <HudToolbar
          board={board}
          turnNumber={gameState.turnNumber}
          language={language}
          muted={props.muted}
          speed={speed}
          showDiceRangePreview={showDiceRangePreview}
          onToggleDiceRangePreview={props.onToggleDiceRangePreview}
          onRequestConcede={
            canPlayerConcede(gameState, localPlayerId)
              ? () => m.patch({ confirmAction: 'concede' })
              : undefined
          }
          onCycleCamera={props.onCycleCamera}
          onCycleSpeed={props.onCycleSpeed}
          onToggleMute={props.onToggleMute}
          onToggleLanguage={props.onToggleLanguage}
          onQuickSave={props.onQuickSave}
          onOpenSaveLoad={props.onOpenSaveLoad}
          onOpenSettings={props.onOpenSettings}
          onOpenLog={() => m.patch({ showLogDrawer: true })}
          onOpenRules={() => m.patch({ showRulesModal: true })}
          onRequestBackToLobby={requestBackToLobby}
          onUiSound={onUiSound}
        />
      </div>

      <OnlineHudStatusStrip
        online={online}
        actingPlayerId={actingPlayer.id}
        players={gameState.players}
        language={language}
      />

      <div className="flex flex-1 items-center justify-start py-2">
        <div className="pointer-events-auto">
          {selectedTileIndex !== null && (
            <TileInspectorCard
              gameState={gameState}
              language={language}
              tileIndex={selectedTileIndex}
              actingPlayerId={actingPlayer.id}
              canProposeTrade={canProposeTrade}
              onQuickTradeTile={(partnerId, tileIndex) =>
                m.openTradeWith({ partnerId, requestTileIndices: [tileIndex] })
              }
              onDispatch={onDispatch}
              onClose={() => onSelectTile(null)}
            />
          )}
        </div>
      </div>

      {flags.showNonBlockingToast && flags.pendingIncoming && (
        <div className="mx-auto mb-2 flex w-full justify-center">
          <IncomingTradeToast
            gameState={gameState}
            board={board}
            language={language}
            pending={flags.pendingIncoming}
            onInspect={() => m.patch({ forceInspectIncomingTrade: true })}
            onDispatch={onDispatch}
          />
        </div>
      )}

      {passAndPlay.needsAck ? (
        <PassAndPlayGatePrompt
          player={activePlayer}
          language={language}
          onReady={() => m.patch({ ackTurnKey: passAndPlay.turnKey })}
        />
      ) : (
        <HudActionDock
          gameState={gameState}
          language={language}
          botChatter={botChatter}
          actingPlayer={actingPlayer}
          currentTile={currentTile}
          canHumanAct={flags.canHumanAct}
          waitingLabel={getWaitingLabel(online, actingPlayer, t)}
          canManageProps={flags.canManageProps}
          buildableCount={buildableCount}
          autoEndTurnSecondsLeft={autoEndTurnSecondsLeft}
          legal={legal}
          viewBoardOnGameOver={m.viewBoardOnGameOver}
          onShowGameOverSummary={() => m.patch({ viewBoardOnGameOver: false })}
          onBackToLobby={onBackToLobby}
          onDispatch={onDispatch}
          onOpenProps={() => m.patch({ showPropsModal: true })}
          onOpenTrade={() => m.patch({ showTradeModal: true })}
          onOpenDebtAssistant={() => m.patch({ showDebtModal: true })}
          onCancelAutoEndTurn={() => m.patch({ cancelledTurnKey: turnPhaseKey })}
          onHoverRollDice={(hoveringRollDice) => m.patch({ hoveringRollDice })}
          onRequestBankruptcy={() => m.patch({ confirmAction: 'bankruptcy' })}
          onUiSound={onUiSound}
        />
      )}

      <button
        type="button"
        onClick={() => {
          onUiSound?.('panelOpen');
          m.patch({ showLogDrawer: true });
        }}
        title={t.activityLogTitle}
        className="game-panel pointer-events-auto fixed right-4 bottom-4 z-10 hidden max-w-[10.5rem] cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] text-amber-100/90 transition hover:border-amber-300/70 lg:inline-flex xl:max-w-[17rem]"
      >
        <GameIcon name="scroll" className="h-3.5 w-3.5 text-amber-300" />
        <span className="truncate font-medium">{latestEventText}</span>
      </button>

      <HudModalsLayer
        hud={props}
        board={board}
        actingPlayerId={actingPlayer.id}
        localPlayerId={localPlayerId}
        canProposeTrade={canProposeTrade}
        modals={m}
        lastRejectedPrefill={lastRejectedPrefill}
        suppressIncomingTrade={flags.suppressIncomingTrade}
      />
    </div>
  );
}
