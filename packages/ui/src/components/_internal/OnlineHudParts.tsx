import type { Language, PlayerState } from '@bil/engine';
import { ONLINE_EMOTES, type OnlineEmoteId, type RoomConnectionStatus } from '@bil/shared';
import { useEffect, useState } from 'react';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, TokenIcon } from '../../primitives';
import type { OnlineHudContext } from '../../types';

/** Live 1-second turn countdown badge with optional +15s extend button for the acting player. */
export function TurnCountdownBadge({
  turnDeadlineMs,
  canExtend,
  language,
  onExtend,
}: {
  turnDeadlineMs: number | null;
  canExtend: boolean;
  language: Language;
  onExtend?: () => void;
}) {
  const t = useT(language);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (turnDeadlineMs === null) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [turnDeadlineMs]);

  if (turnDeadlineMs === null) return null;
  const secondsLeft = Math.max(0, Math.ceil((turnDeadlineMs - nowMs) / 1000));
  const urgent = secondsLeft <= 10;

  return (
    <div
      data-testid="online-turn-timer"
      className={`game-panel pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold tabular-nums ${
        urgent ? 'border-rose-400/75 text-rose-200' : 'border-amber-400/40 text-amber-100'
      }`}
    >
      <span>
        {t.onlineTurnTimerLabel}: {secondsLeft}s
      </span>
      {canExtend && onExtend && (
        <GameButton
          variant="gold"
          size="sm"
          data-testid="online-extend-timer-btn"
          onClick={onExtend}
        >
          {t.onlineExtendTimer}
        </GameButton>
      )}
    </div>
  );
}

/** Compact room connection status pill displayed in online lobby and HUD matches. */
export function ConnectionStatusBadge({
  roomCode,
  status,
  language,
}: {
  roomCode?: string;
  status: RoomConnectionStatus;
  language: Language;
}) {
  const t = useT(language);
  const labelMap: Record<RoomConnectionStatus, string> = {
    connected: t.onlineConnected,
    connecting: t.onlineConnecting,
    reconnecting: t.onlineReconnecting,
    disconnected: t.onlineDisconnected,
  };
  const dotClass =
    status === 'connected'
      ? 'bg-emerald-400'
      : status === 'disconnected'
        ? 'bg-rose-400'
        : 'bg-amber-400 animate-pulse';

  return (
    <div
      data-testid="online-connection-badge"
      className="game-panel pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 px-2.5 py-1 text-[11px] font-bold text-amber-100"
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} />
      {roomCode && <span className="tracking-wider text-amber-300">{roomCode}</span>}
      <span className="text-amber-100/75">
        {roomCode ? `· ${labelMap[status]}` : labelMap[status]}
      </span>
    </div>
  );
}

/** Banner alerting the local player when AFK bot takeover is active, with a Resume Control button. */
export function ResumeControlBanner({
  language,
  onResumeControl,
}: {
  language: Language;
  onResumeControl?: () => void;
}) {
  const t = useT(language);
  return (
    <div
      data-testid="online-bot-takeover-banner"
      className="pointer-events-auto mx-auto flex w-fit flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-amber-400/75 bg-amber-950/90 px-4 py-2 text-xs font-semibold text-amber-100 shadow-xl"
    >
      <span>{t.onlineBotTakeoverBanner}</span>
      {onResumeControl && (
        <GameButton
          variant="gold"
          size="sm"
          data-testid="online-resume-control-btn"
          onClick={onResumeControl}
        >
          {t.onlineResumeControl}
        </GameButton>
      )}
    </div>
  );
}

/** Compact quick-emote picker and received emote speech bubble for online rooms. */
export function OnlineEmoteBar({
  online,
  players,
  language,
}: {
  online: OnlineHudContext;
  players: readonly PlayerState[];
  language: Language;
}) {
  const t = useT(language);
  const [open, setOpen] = useState(false);
  const sender = online.lastEmote
    ? players.find((p) => p.id === online.lastEmote?.playerId)
    : undefined;

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1.5">
      {online.lastEmote && sender && (
        <div
          key={online.lastEmote.id}
          data-testid="online-emote-bubble"
          className="game-panel animate-fade-slide-down flex items-center gap-1.5 rounded-full border border-amber-300/60 px-3 py-1 text-xs font-bold text-amber-50 shadow-lg"
        >
          <TokenIcon token={sender.token} className="h-3.5 w-3.5 text-amber-300" />
          <span className="text-amber-300">{sender.name}:</span>
          <span>{t.onlineEmotes[online.lastEmote.emote]}</span>
        </div>
      )}

      {online.onSendEmote && (
        <div className="flex flex-wrap items-center gap-1">
          <GameButton
            variant="wood"
            size="sm"
            data-testid="online-emote-toggle-btn"
            onClick={() => setOpen((v) => !v)}
          >
            <GameIcon name="sparkle" className="h-3.5 w-3.5 text-amber-300" />
            <span>{t.onlineEmotesLabel}</span>
          </GameButton>
          {open && (
            <div className="game-panel flex flex-wrap items-center gap-1 rounded-2xl p-1.5">
              {ONLINE_EMOTES.map((emoteId: OnlineEmoteId) => (
                <button
                  key={emoteId}
                  type="button"
                  data-testid={`online-emote-${emoteId}`}
                  onClick={() => {
                    online.onSendEmote?.(emoteId);
                    setOpen(false);
                  }}
                  className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold text-amber-100 transition hover:bg-amber-400/20 hover:text-amber-200"
                >
                  {t.onlineEmotes[emoteId]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Pass-and-Play turn handoff gate prompting the next human player to confirm readiness. */
export function PassAndPlayGatePrompt({
  player,
  language,
  onReady,
}: {
  player: PlayerState;
  language: Language;
  onReady: () => void;
}) {
  const t = useT(language);
  return (
    <div
      data-testid="pass-and-play-gate"
      className="game-panel pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-400/80 px-4 py-2.5 shadow-xl"
    >
      <span
        className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-100/60 text-white"
        style={{ backgroundColor: player.color }}
      >
        <TokenIcon token={player.token} className="h-4 w-4" />
      </span>
      <span className="game-font-display text-sm font-extrabold text-amber-100">
        {t.passAndPlayTitle}: <span className="text-amber-300">{player.name}</span>
      </span>
      <GameButton variant="gold" size="sm" data-testid="pass-and-play-ready-btn" onClick={onReady}>
        {t.passAndPlayAction}
      </GameButton>
    </div>
  );
}
