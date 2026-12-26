import type { DomainEvent, GameState, Language, PlayerState } from '@bil/engine';
import { useT } from '../../i18n/translations';
import type { OnlineHudContext } from '../../types';
import { formatEventEntry } from '../ActivityLogDrawer';
import {
  ConnectionStatusBadge,
  OnlineEmoteBar,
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
