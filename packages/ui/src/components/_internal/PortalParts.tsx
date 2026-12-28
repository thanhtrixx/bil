import type { Language, TokenKind } from '@bil/engine';
import { cycleNext, type GuestProfile, PLAYER_COLORS, TOKEN_KINDS } from '@bil/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, TokenIcon } from '../../primitives';
import type { PortalGameEntry } from '../../types';

const EDITOR_PANEL_ID = 'portal-profile-editor';
const PROFILE_NAME_INPUT_ID = 'portal-profile-name-input';
const ROOM_CODE_INPUT_ID = 'portal-room-code-input';

function formatPlayerRange(minPlayers: number, maxPlayers: number, unit: string): string {
  return minPlayers === maxPlayers
    ? `${minPlayers} ${unit}`
    : `${minPlayers}–${maxPlayers} ${unit}`;
}

/** Props for the top navigation bar of the BIL portal. */
export interface PortalHeaderProps {
  language: Language;
  guestProfile: GuestProfile;
  sfxMuted: boolean;
  profileOpen: boolean;
  onToggleProfile: () => void;
  onChangeLanguage: (lang: Language) => void;
  onToggleMute: () => void;
  onClickSound: () => void;
}

/** Top header bar with brand identity, guest profile trigger, language toggle, and audio mute. */
export function PortalHeader({
  language,
  guestProfile,
  sfxMuted,
  profileOpen,
  onToggleProfile,
  onChangeLanguage,
  onToggleMute,
  onClickSound,
}: PortalHeaderProps) {
  const t = useT(language);
  const nextLang: Language = language === 'vi' ? 'en' : 'vi';
  const muteLabel = sfxMuted ? t.portalUnmuteAudio : t.portalMuteAudio;

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20 pb-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/60 bg-gradient-to-br from-amber-300/30 via-amber-500/20 to-amber-950/70 text-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.22),inset_0_1px_0_rgba(255,255,255,0.28)]">
          <GameIcon name="crown" className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <h1 className="game-font-display bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-[clamp(1.5rem,1.2rem+1.2vw,2.1rem)] leading-none font-extrabold tracking-tight text-transparent">
            BIL
          </h1>
          <p className="mt-1 truncate text-xs text-amber-100/75 sm:text-sm">{t.portalSubtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="portal-profile-btn"
          aria-expanded={profileOpen}
          aria-controls={EDITOR_PANEL_ID}
          onClick={onToggleProfile}
          className="game-panel-inset flex min-h-10 cursor-pointer items-center gap-2 rounded-2xl px-2.5 py-1.5 text-left transition hover:border-amber-300/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-amber-100/45 text-white shadow"
            style={{ backgroundColor: guestProfile.color }}
          >
            <TokenIcon token={guestProfile.avatar} className="h-4 w-4" />
          </span>
          <span className="max-w-[9rem] truncate text-xs font-bold text-amber-50 sm:text-sm">
            {guestProfile.name}
          </span>
          <span className="sr-only">{t.portalProfileEdit}</span>
        </button>

        <button
          type="button"
          data-testid="portal-lang-btn"
          aria-label={t.language}
          onClick={() => {
            onClickSound();
            onChangeLanguage(nextLang);
          }}
          className="game-panel-inset game-font-display flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl px-3 text-xs font-extrabold tracking-wider text-amber-200 uppercase transition hover:border-amber-300/55 hover:text-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          {language}
        </button>

        <button
          type="button"
          data-testid="portal-mute-btn"
          aria-pressed={sfxMuted}
          aria-label={muteLabel}
          onClick={() => {
            onClickSound();
            onToggleMute();
          }}
          className="game-panel-inset flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-amber-200 transition hover:border-amber-300/55 hover:text-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          <GameIcon name={sfxMuted ? 'soundOff' : 'soundOn'} className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

/** Props for the inline guest profile editor panel. */
export interface GuestProfileEditorProps {
  language: Language;
  guestProfile: GuestProfile;
  onSave: (patch: Partial<Pick<GuestProfile, 'name' | 'avatar' | 'color'>>) => void;
  onCancel: () => void;
  onClickSound: () => void;
}

/** Inline form to edit guest display name, token avatar, and accent color. */
export function GuestProfileEditor({
  language,
  guestProfile,
  onSave,
  onCancel,
  onClickSound,
}: GuestProfileEditorProps) {
  const t = useT(language);
  const [nameDraft, setNameDraft] = useState(guestProfile.name);
  const [avatarDraft, setAvatarDraft] = useState<TokenKind>(guestProfile.avatar);
  const [colorDraft, setColorDraft] = useState<string>(guestProfile.color);

  useEffect(() => {
    setNameDraft(guestProfile.name);
    setAvatarDraft(guestProfile.avatar);
    setColorDraft(guestProfile.color);
  }, [guestProfile.avatar, guestProfile.color, guestProfile.name]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onClickSound();
    onSave({
      name: nameDraft.trim() || guestProfile.name,
      avatar: avatarDraft,
      color: colorDraft,
    });
  };

  return (
    <form
      id={EDITOR_PANEL_ID}
      aria-label={t.portalProfileEdit}
      onSubmit={handleSubmit}
      className="game-panel-inset mt-3 flex flex-col gap-3 rounded-2xl border border-amber-400/35 p-3.5 sm:flex-row sm:flex-wrap sm:items-end"
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          aria-label={t.lobbyChooseToken}
          onClick={() => {
            onClickSound();
            setAvatarDraft((cur) => cycleNext(TOKEN_KINDS, cur));
          }}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-amber-100/55 text-white shadow transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          style={{ backgroundColor: colorDraft }}
        >
          <TokenIcon token={avatarDraft} className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <label
            htmlFor={PROFILE_NAME_INPUT_ID}
            className="block text-[11px] font-bold tracking-wider text-amber-300/90 uppercase"
          >
            {t.portalProfileEdit}
          </label>
          <input
            id={PROFILE_NAME_INPUT_ID}
            name="guestName"
            type="text"
            maxLength={24}
            autoComplete="nickname"
            data-testid="portal-profile-name-input"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder={t.portalProfileNamePlaceholder}
            className="mt-1 min-h-10 w-full min-w-[10rem] rounded-xl border border-amber-400/25 bg-[#0e0a07]/90 px-3 py-1.5 text-sm font-semibold text-amber-50 focus:border-amber-300/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/40"
          />
        </div>
      </div>

      <fieldset className="flex items-center gap-1.5 pb-1.5">
        <legend className="sr-only">{t.lobbyChooseColor}</legend>
        {PLAYER_COLORS.map((hex) => {
          const active = colorDraft === hex;
          return (
            <button
              key={hex}
              type="button"
              aria-label={hex}
              aria-pressed={active}
              onClick={() => {
                onClickSound();
                setColorDraft(hex);
              }}
              className={`h-7 w-7 cursor-pointer rounded-full border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                active ? 'scale-110 border-white ring-2 ring-amber-300' : 'border-white/35'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}
      </fieldset>

      <div className="flex items-center justify-end gap-2 sm:ml-auto">
        <GameButton
          variant="ghost"
          size="md"
          onClick={() => {
            onClickSound();
            onCancel();
          }}
        >
          {t.cancel}
        </GameButton>
        <GameButton type="submit" variant="gold" size="md" data-testid="portal-profile-save-btn">
          <GameIcon name="check" className="h-4 w-4" />
          <span>{t.portalProfileSave}</span>
        </GameButton>
      </div>
    </form>
  );
}

/** Props for the quick-join room code bar on the portal. */
export interface PortalQuickJoinBarProps {
  language: Language;
  roomError?: string | null;
  joiningRoom?: boolean;
  onJoinRoomCode: (code: string) => void;
  onClickSound: () => void;
}

/** Room-code form allowing players to jump directly into an active online match. */
export function PortalQuickJoinBar({
  language,
  roomError,
  joiningRoom = false,
  onJoinRoomCode,
  onClickSound,
}: PortalQuickJoinBarProps) {
  const t = useT(language);
  const [roomCode, setRoomCode] = useState('');
  const cleanCode = roomCode.trim().toUpperCase();
  const canSubmit = cleanCode.length >= 6 && !joiningRoom;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    onClickSound();
    onJoinRoomCode(cleanCode);
  };

  return (
    <div className="mt-4">
      <form
        onSubmit={handleSubmit}
        className="game-panel-inset flex flex-col gap-2.5 rounded-2xl p-3.5 sm:flex-row sm:items-end"
      >
        <div className="min-w-0 flex-1">
          <label
            htmlFor={ROOM_CODE_INPUT_ID}
            className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-emerald-300/90 uppercase"
          >
            <GameIcon name="users" className="h-3.5 w-3.5" />
            <span>{t.portalQuickJoinLabel}</span>
          </label>
          <input
            id={ROOM_CODE_INPUT_ID}
            name="roomCode"
            type="text"
            maxLength={6}
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="go"
            data-testid="portal-room-code-input"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            placeholder={t.onlineRoomCodePlaceholder}
            aria-invalid={Boolean(roomError)}
            aria-describedby={roomError ? 'portal-room-error' : undefined}
            className="mt-1.5 min-h-11 w-full rounded-xl border border-amber-400/25 bg-[#0e0a07]/90 px-3.5 py-2 text-center font-mono text-sm font-extrabold tracking-[0.26em] text-amber-200 uppercase placeholder:tracking-normal placeholder:text-amber-100/40 focus:border-emerald-400/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40 sm:max-w-xs sm:text-left"
          />
        </div>

        <GameButton
          type="submit"
          variant="emerald"
          size="md"
          data-testid="portal-join-room-btn"
          disabled={!canSubmit}
          className="min-h-11 sm:shrink-0"
        >
          <GameIcon name="bolt" className="h-4 w-4" />
          <span>{joiningRoom ? t.onlineConnecting : t.portalQuickJoinBtn}</span>
        </GameButton>
      </form>

      {roomError && (
        <div
          id="portal-room-error"
          role="alert"
          className="mt-2 rounded-xl border border-rose-400/50 bg-rose-950/75 px-3.5 py-2 text-xs font-semibold text-rose-200"
        >
          {roomError}
        </div>
      )}
    </div>
  );
}

/** Props for an individual game catalog card in the portal grid. */
export interface PortalGameCardProps {
  game: PortalGameEntry;
  language: Language;
  onSelectGame: (gameId: string) => void;
  onClickSound: () => void;
}

/** Responsive tabletop card representing a playable or upcoming game on the portal. */
export function PortalGameCard({
  game,
  language,
  onSelectGame,
  onClickSound,
}: PortalGameCardProps) {
  const t = useT(language);
  const playable = game.status === 'playable';
  const statusClass = playable
    ? 'border-emerald-400/40 bg-emerald-500/18 text-emerald-200'
    : 'border-amber-200/25 bg-[#120d0a]/80 text-amber-100/65';

  return (
    <article
      className="flex h-full flex-col justify-between rounded-3xl border p-4 shadow-[0_14px_32px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,244,214,0.12)] transition hover:-translate-y-0.5"
      style={{
        borderColor: playable ? `${game.accent}70` : 'rgba(251,191,36,0.18)',
        background: `linear-gradient(165deg, ${game.accent}1f 0%, rgba(30,22,17,0.92) 48%, rgba(20,15,12,0.96) 100%)`,
      }}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div
            className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border text-2xl shadow-inner"
            style={{
              backgroundColor: `${game.accent}24`,
              borderColor: `${game.accent}66`,
            }}
            aria-hidden="true"
          >
            {game.emoji}
          </div>

          <div className="flex flex-wrap justify-end gap-1.5">
            {game.badge && (
              <span className="rounded-full border border-amber-300/45 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-200 uppercase">
                {game.badge[language]}
              </span>
            )}
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${statusClass}`}
            >
              {playable ? t.portalPlayableBadge : t.portalComingSoonBadge}
            </span>
          </div>
        </div>

        <h2 className="game-font-display mt-3.5 text-lg leading-tight font-extrabold text-amber-50">
          {game.title[language]}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-amber-100/75 sm:text-sm">
          {game.tagline[language]}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-amber-400/15 pt-3.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200/80">
          <GameIcon name="users" className="h-3.5 w-3.5" />
          <span>{formatPlayerRange(game.minPlayers, game.maxPlayers, t.portalPlayersUnit)}</span>
        </span>

        {playable ? (
          <GameButton
            variant="gold"
            size="md"
            data-testid={`portal-game-${game.id}`}
            onClick={() => {
              onClickSound();
              onSelectGame(game.id);
            }}
          >
            <GameIcon name="dice" className="h-4 w-4" />
            <span>{t.portalPlayNow}</span>
          </GameButton>
        ) : (
          <GameButton
            variant="wood"
            size="md"
            disabled
            data-testid={`portal-game-${game.id}`}
            className="opacity-70"
          >
            <span>{t.portalComingSoonBadge}</span>
          </GameButton>
        )}
      </div>
    </article>
  );
}
