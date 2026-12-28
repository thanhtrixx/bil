import {
  type BotPersonality,
  type HouseRulesConfig,
  type Language,
  MAPS,
  type MapId,
  type TokenKind,
} from '@bil/engine';
import { cycleNext, MAP_IDS, PLAYER_COLORS, type QualityTier, TOKEN_KINDS } from '@bil/shared';
import type { useT } from '../../i18n/translations';
import { GameButton, GameIcon, TokenIcon } from '../../primitives';
import { HouseRulesFields } from './HouseRulesFields';

/** Mutable lobby slot configuration for a single local human or bot seat. */
export interface LobbyPlayerSlotData {
  slotId: string;
  name: string;
  isBot: boolean;
  personality: BotPersonality;
  token: TokenKind;
  color: string;
}

const MAP_EMOJI: Record<MapId, string> = {
  vietnam: '🇻🇳',
  international: '🌍',
};

/** Default six-player roster pre-populated in the offline lobby setup screen. */
export const DEFAULT_PLAYERS: LobbyPlayerSlotData[] = [
  {
    slotId: 'slot-1',
    name: 'Minh',
    isBot: false,
    personality: 'balanced',
    token: 'tophat',
    color: PLAYER_COLORS[0],
  },
  {
    slotId: 'slot-2',
    name: 'Linh (Bot)',
    isBot: true,
    personality: 'balanced',
    token: 'car',
    color: PLAYER_COLORS[1],
  },
  {
    slotId: 'slot-3',
    name: 'Khang (Bot)',
    isBot: true,
    personality: 'aggressive',
    token: 'ship',
    color: PLAYER_COLORS[2],
  },
  {
    slotId: 'slot-4',
    name: 'Vy (Bot)',
    isBot: true,
    personality: 'conservative',
    token: 'crown',
    color: PLAYER_COLORS[3],
  },
  {
    slotId: 'slot-5',
    name: 'An (Bot)',
    isBot: true,
    personality: 'balanced',
    token: 'rocket',
    color: PLAYER_COLORS[4],
  },
  {
    slotId: 'slot-6',
    name: 'Hoa (Bot)',
    isBot: true,
    personality: 'aggressive',
    token: 'gem',
    color: PLAYER_COLORS[5],
  },
];

const QUALITY_OPTIONS: ReadonlyArray<{
  id: QualityTier;
  labelKey: 'qualityLow' | 'qualityMedium' | 'qualityHigh';
}> = [
  { id: 'low', labelKey: 'qualityLow' },
  { id: 'medium', labelKey: 'qualityMedium' },
  { id: 'high', labelKey: 'qualityHigh' },
];

/** Wrap a lobby button callback so it also triggers the UI click sound. */
export const runLobbyClick = (fn: () => void, onClickSound: () => void) => () => {
  fn();
  onClickSound();
};

/** Compute active vs. inactive styling classes for segmented lobby pill controls. */
export function segmentPillClass(active: boolean): string {
  return active
    ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#211506] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_3px_rgba(0,0,0,0.4)]'
    : 'text-amber-100/75 hover:bg-amber-400/12 hover:text-amber-50';
}

/** Header bar inside LobbyScreen with title badge and mode/language/quality toggles. */
export function LobbyHeader({
  language,
  quality,
  mode,
  hasOnline,
  t,
  onChangeMode,
  onChangeLanguage,
  onChangeQuality,
  onClickSound,
  onBackToPortal,
}: {
  language: Language;
  quality: QualityTier;
  mode: 'offline' | 'online';
  hasOnline: boolean;
  t: ReturnType<typeof useT>;
  onChangeMode: (next: 'offline' | 'online') => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeQuality: (q: QualityTier) => void;
  onClickSound: () => void;
  onBackToPortal?: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20 pb-3.5">
      <div className="flex min-w-0 items-center gap-3">
        {onBackToPortal && (
          <GameButton
            variant="wood"
            size="sm"
            data-testid="back-portal-btn"
            onClick={runLobbyClick(onBackToPortal, onClickSound)}
          >
            <GameIcon name="home" className="h-3.5 w-3.5" />
            <span>{t.backToPortal}</span>
          </GameButton>
        )}
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-300/60 bg-gradient-to-br from-amber-300/30 via-amber-500/20 to-amber-950/60 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.24),inset_0_1px_0_rgba(255,255,255,0.3)]">
          <GameIcon name="crown" className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="game-font-display bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-[clamp(1.35rem,1.05rem+1.25vw,1.9rem)] leading-none font-extrabold text-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]">
              {t.appTitle}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-200 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              {t.liveBoardPreview}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-amber-100/70">{t.appSubtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {hasOnline && (
          <fieldset
            aria-label={t.modeOnline}
            className="game-panel-inset inline-flex items-center rounded-xl p-0.5"
          >
            {(['offline', 'online'] as const).map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`lobby-mode-${m}`}
                aria-pressed={mode === m}
                onClick={runLobbyClick(() => onChangeMode(m), onClickSound)}
                className={`game-font-display cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${segmentPillClass(mode === m)}`}
              >
                {m === 'offline' ? t.modeOffline : t.modeOnline}
              </button>
            ))}
          </fieldset>
        )}

        <fieldset
          aria-label={t.language}
          className="game-panel-inset inline-flex items-center rounded-xl p-0.5"
        >
          {(['vi', 'en'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              aria-pressed={language === lang}
              onClick={runLobbyClick(() => onChangeLanguage(lang), onClickSound)}
              className={`game-font-display cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition ${segmentPillClass(language === lang)}`}
            >
              {lang}
            </button>
          ))}
        </fieldset>

        <fieldset
          aria-label={t.quality}
          className="game-panel-inset inline-flex items-center rounded-xl p-0.5"
        >
          {QUALITY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={quality === opt.id}
              onClick={runLobbyClick(() => onChangeQuality(opt.id), onClickSound)}
              className={`game-font-display cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold transition ${segmentPillClass(quality === opt.id)}`}
            >
              {t[opt.labelKey]}
            </button>
          ))}
        </fieldset>
      </div>
    </header>
  );
}

/** Board-map picker cards section inside LobbyScreen. */
export function LobbyMapSection({
  language,
  mapId,
  t,
  onSelectMap,
}: {
  language: Language;
  mapId: MapId;
  t: ReturnType<typeof useT>;
  onSelectMap: (id: MapId) => void;
}) {
  return (
    <section className="mt-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-300/90 uppercase">
        <GameIcon name="map" className="h-3.5 w-3.5" />
        <span>{t.selectMap}</span>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {MAP_IDS.map((id) => {
          const mapMeta = MAPS[id];
          const active = mapId === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`map-option-${id}`}
              aria-pressed={active}
              onClick={() => onSelectMap(id)}
              className={`cursor-pointer rounded-2xl border p-3 text-left transition ${
                active
                  ? 'border-amber-300/90 bg-gradient-to-br from-amber-500/24 via-amber-700/15 to-[#1a120d]/90 shadow-[0_0_24px_rgba(251,191,36,0.22),inset_0_1px_0_rgba(254,243,199,0.24)] ring-1 ring-amber-300/35'
                  : 'border-amber-400/20 bg-[#120d0a]/72 hover:border-amber-400/45 hover:bg-[#1e1611]/82'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-[#1e1510]/90 text-sm">
                    {MAP_EMOJI[id]}
                  </span>
                  <span className="game-font-display truncate text-sm font-bold text-amber-50">
                    {mapMeta.name[language]}
                  </span>
                </div>
                {active && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#211506] shadow">
                    <GameIcon name="check" className="h-3 w-3" />
                  </span>
                )}
              </div>
              <p className="mt-1 line-clamp-1 pl-9 text-[11px] text-amber-100/65">
                {mapMeta.subtitle[language]}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Single editable player or bot seat row inside LobbyScreen. */
export function LobbyPlayerSlot({
  slot,
  idx,
  t,
  onPatch,
  onClickSound,
}: {
  slot: LobbyPlayerSlotData;
  idx: number;
  t: ReturnType<typeof useT>;
  onPatch: (patch: Partial<LobbyPlayerSlotData>) => void;
  onClickSound: () => void;
}) {
  return (
    <div className="game-panel-inset flex items-center gap-1.5 rounded-xl px-2 py-1.5">
      <button
        type="button"
        title={t.lobbyChooseToken}
        aria-label={t.lobbyChooseToken}
        onClick={runLobbyClick(
          () => onPatch({ token: cycleNext(TOKEN_KINDS, slot.token) }),
          onClickSound,
        )}
        className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition hover:scale-105"
        style={{
          backgroundColor: `${slot.color}2e`,
          border: `1px solid ${slot.color}`,
          color: '#fef3c7',
        }}
      >
        <TokenIcon token={slot.token} className="h-4 w-4" />
      </button>

      <button
        type="button"
        title={t.lobbyChooseColor}
        aria-label={t.lobbyChooseColor}
        onClick={runLobbyClick(
          () => onPatch({ color: cycleNext(PLAYER_COLORS, slot.color) }),
          onClickSound,
        )}
        className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded-full border border-amber-100/60 shadow-[inset_0_1px_2px_rgba(255,255,255,0.45)] transition hover:scale-110"
        style={{ backgroundColor: slot.color }}
      />

      <input
        type="text"
        value={slot.name}
        onChange={(e) => onPatch({ name: e.target.value })}
        className="min-w-0 flex-1 rounded-lg border border-amber-400/15 bg-[#0e0a07]/85 px-2 py-1 text-xs font-medium text-amber-50 outline-none focus:border-amber-400/65 focus:ring-1 focus:ring-amber-400/35"
      />

      {slot.isBot && (
        <select
          aria-label={t.lobbyBotStyle}
          data-testid={`lobby-bot-personality-${idx}`}
          value={slot.personality}
          onChange={(e) => onPatch({ personality: e.target.value as BotPersonality })}
          className="shrink-0 rounded-lg border border-amber-400/25 bg-[#231912] px-1.5 py-1 text-[11px] font-semibold text-amber-100 outline-none focus:border-amber-400/70"
        >
          <option value="conservative">{t.personalityConservative}</option>
          <option value="balanced">{t.personalityBalanced}</option>
          <option value="aggressive">{t.personalityAggressive}</option>
        </select>
      )}

      <button
        type="button"
        onClick={runLobbyClick(() => onPatch({ isBot: !slot.isBot }), onClickSound)}
        className={`game-font-display shrink-0 cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
          slot.isBot
            ? 'border-sky-400/30 bg-sky-500/18 text-sky-200 hover:bg-sky-500/28'
            : 'border-emerald-400/35 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
        }`}
      >
        {slot.isBot ? t.bot : t.human}
      </button>
    </div>
  );
}

/** House-rule toggle section inside LobbyScreen. */
export function LobbyHouseRulesSection({
  houseRules,
  language,
  t,
  onChangeRules,
  onClickSound,
}: {
  houseRules: HouseRulesConfig;
  language: Language;
  t: ReturnType<typeof useT>;
  onChangeRules: (next: HouseRulesConfig) => void;
  onClickSound: () => void;
}) {
  return (
    <section className="game-panel-inset mt-3.5 rounded-2xl p-2.5">
      <div className="mb-2 flex items-center gap-1.5 px-0.5 text-[11px] font-bold tracking-wider text-amber-300/90 uppercase">
        <GameIcon name="scroll" className="h-3.5 w-3.5" />
        <span>{t.houseRulesTitle}</span>
      </div>
      <HouseRulesFields
        houseRules={houseRules}
        language={language}
        testIdPrefix="lobby-rule"
        showIcons
        onChangeRule={(patch) => onChangeRules({ ...houseRules, ...patch })}
        onClickSound={onClickSound}
      />
    </section>
  );
}
