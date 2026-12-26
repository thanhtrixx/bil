import type { DomainEvent, GameState, Language, PlayerState } from '@bil/engine';
import type { ComponentProps } from 'react';
import { useT } from '../../i18n/translations';
import { GameIcon } from '../../primitives';
import type { OnlineHudContext } from '../../types';
import { formatEventEntry } from '../ActivityLogDrawer';
import { TileInspectorCard } from '../TileInspectorCard';
import { HudActionDock } from './HudActionDock';
import { HudPlayerRoster, HudToolbar } from './HudTopBar';
import { IncomingTradeToast } from './IncomingTradeToast';
import {
  ConnectionStatusBadge,
  OnlineEmoteBar,
  PassAndPlayGatePrompt,
  ResumeControlBanner,
  TurnCountdownBadge,
} from './OnlineHudParts';
import type { ConfirmActionKind } from './useHudDerivedState';

/** Resolve localized title and body copy for the active confirmation modal action. */
export function getConfirmCopy(
  confirmAction: ConfirmActionKind,
  t: ReturnType<typeof useT>,
): { title: string; message: string } {
  if (confirmAction === 'bankruptcy') {
    return { title: t.confirmBankruptcyTitle, message: t.confirmBankruptcyBody };
  }
  if (confirmAction === 'concede') {
    return { title: t.confirmConcedeTitle, message: t.confirmConcedeBody };
  }
  return { title: t.confirmBackToLobbyTitle, message: t.confirmBackToLobbyBody };
}

/** Return a localized waiting status label when another player is acting in an online room. */
export function getWaitingLabel(
  online: OnlineHudContext | null,
  actingPlayer: PlayerState,
  t: ReturnType<typeof useT>,
): string | undefined {
  if (!online || actingPlayer.id === online.localPlayerId) return undefined;
  return `${t.onlineWaitingForPlayer} ${actingPlayer.name}`;
}

/** Transient floating pill announcing whose turn just began. */
export function TurnChangeRibbon({
  ribbon,
  language,
}: {
  ribbon: { id: number; player: PlayerState } | null;
  language: Language;
}) {
  const t = useT(language);
  if (!ribbon) return null;

  const label = ribbon.player.isBot
    ? `${t.turnBannerPrefix} ${ribbon.player.name}`
    : t.yourTurnBanner;

  return (
    <div
      key={ribbon.id}
      className="animate-turn-ribbon-in pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2"
    >
      <div className="game-panel flex items-center gap-2 rounded-full border-amber-400/80 px-4 py-1.5 shadow-xl shadow-amber-950/50">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-amber-100/70"
          style={{ backgroundColor: ribbon.player.color }}
        />
        <span className="game-font-display text-xs font-extrabold tracking-wide text-amber-200 sm:text-sm">
          {label}
        </span>
      </div>
    </div>
  );
}

/** Online multiplayer status strip showing connection state, turn timer, emotes, and takeover banner. */
export function OnlineHudStatusStrip({
  online,
  actingPlayerId,
  players,
  language,
}: {
  online: OnlineHudContext | null | undefined;
  actingPlayerId: string;
  players: readonly PlayerState[];
  language: Language;
}) {
  if (!online) return null;
  return (
    <>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ConnectionStatusBadge
            roomCode={online.roomCode}
            status={online.connectionStatus}
            language={language}
          />
          <TurnCountdownBadge
            turnDeadlineMs={online.turnDeadlineMs}
            canExtend={actingPlayerId === online.localPlayerId && !online.timerExtendedThisTurn}
            language={language}
            onExtend={online.onExtendTimer}
          />
        </div>
        <OnlineEmoteBar online={online} players={players} language={language} />
      </div>
      {online.isBotTakeover && (
        <div className="mt-1.5">
          <ResumeControlBanner language={language} onResumeControl={online.onResumeControl} />
        </div>
      )}
    </>
  );
}

/** Desktop-only single-line event ticker pill that opens the activity log drawer. */
export function HudEventTickerPill({
  title,
  latestEventText,
  onClick,
}: {
  title: string;
  latestEventText: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="game-panel pointer-events-auto fixed right-4 bottom-4 z-10 hidden max-w-[10.5rem] cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] text-amber-100/90 transition hover:border-amber-300/70 lg:inline-flex xl:max-w-[17rem]"
    >
      <GameIcon name="scroll" className="h-3.5 w-3.5 text-amber-300" />
      <span className="truncate font-medium">{latestEventText}</span>
    </button>
  );
}

/** Top HUD bar combining player plaques, brass toolbar controls, and online status strip. */
export function HudTopBarSection({
  gameState,
  language,
  online,
  actingPlayerId,
  onSelectPlayer,
  onUiSound,
  toolbar,
}: {
  gameState: GameState;
  language: Language;
  online: OnlineHudContext | null;
  actingPlayerId: string;
  onSelectPlayer: (playerId: string) => void;
  onUiSound?: (id: 'uiClick' | 'panelOpen' | 'turnChime') => void;
  toolbar: ComponentProps<typeof HudToolbar>;
}) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <HudPlayerRoster
          gameState={gameState}
          language={language}
          onSelectPlayer={onSelectPlayer}
          onUiSound={onUiSound}
        />
        <HudToolbar {...toolbar} />
      </div>

      <OnlineHudStatusStrip
        online={online}
        actingPlayerId={actingPlayerId}
        players={gameState.players}
        language={language}
      />
    </>
  );
}

/** Return the formatted text for the latest domain event or a fallback label when empty. */
export function getLatestEventText(
  recentEvents: readonly DomainEvent[],
  gameState: GameState,
  language: Language,
  fallbackLabel: string,
): string {
  if (recentEvents.length === 0) return fallbackLabel;
  const latest = recentEvents[recentEvents.length - 1]!;
  return formatEventEntry(latest, gameState, language).text;
}

/** Middle floating tile-inspector slot rendered when a board tile is selected. */
export function HudTileInspectorSlot({
  selectedTileIndex,
  inspectorProps,
}: {
  selectedTileIndex: number | null;
  inspectorProps: Omit<ComponentProps<typeof TileInspectorCard>, 'tileIndex'>;
}) {
  return (
    <div className="flex flex-1 items-center justify-start py-2">
      <div className="pointer-events-auto">
        {selectedTileIndex !== null && (
          <TileInspectorCard {...inspectorProps} tileIndex={selectedTileIndex} />
        )}
      </div>
    </div>
  );
}

/** Centered non-blocking incoming bot-trade toast slot. */
export function HudIncomingTradeSlot({
  visible,
  pending,
  toastProps,
}: {
  visible: boolean;
  pending: GameState['pendingTrade'];
  toastProps: Omit<ComponentProps<typeof IncomingTradeToast>, 'pending'>;
}) {
  if (!visible || !pending) return null;
  return (
    <div className="mx-auto mb-2 flex w-full justify-center">
      <IncomingTradeToast {...toastProps} pending={pending} />
    </div>
  );
}

/** Bottom HUD console switching between pass-and-play handoff prompt and the main action dock. */
export function HudBottomConsoleSlot({
  needsPassAndPlayAck,
  activePlayer,
  language,
  onReady,
  dockProps,
}: {
  needsPassAndPlayAck: boolean;
  activePlayer: PlayerState;
  language: Language;
  onReady: () => void;
  dockProps: ComponentProps<typeof HudActionDock>;
}) {
  if (needsPassAndPlayAck) {
    return <PassAndPlayGatePrompt player={activePlayer} language={language} onReady={onReady} />;
  }
  return <HudActionDock {...dockProps} />;
}
