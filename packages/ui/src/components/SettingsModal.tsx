import type { Language } from '@bil/engine';
import { type AudioSettings, QUALITY_TIERS, type QualityTier } from '@bil/shared';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon, type GameIconName, GameSwitch } from '../primitives';
import { ModalDialog } from './ModalDialog';

/** Props for SettingsModal configuring audio, graphics quality, language, and gameplay toggles. */
export interface SettingsModalProps {
  open: boolean;
  language: Language;
  quality: QualityTier;
  audio: AudioSettings;
  autoCamera: boolean;
  botChatterEnabled: boolean;
  fastForwardBots?: boolean;
  autoEndTurn?: boolean;
  autoDeclineBotTrades?: boolean;
  nonBlockingTrades?: boolean;
  showDiceRangePreview?: boolean;
  passAndPlayGate?: boolean;
  onChangeAudio: (next: AudioSettings) => void;
  onChangeAutoCamera: (enabled: boolean) => void;
  onChangeBotChatter: (enabled: boolean) => void;
  onChangeFastForwardBots?: (enabled: boolean) => void;
  onChangeAutoEndTurn?: (enabled: boolean) => void;
  onChangeAutoDeclineBotTrades?: (enabled: boolean) => void;
  onChangeNonBlockingTrades?: (enabled: boolean) => void;
  onChangeShowDiceRangePreview?: (enabled: boolean) => void;
  onChangePassAndPlayGate?: (enabled: boolean) => void;
  onChangeQuality: (q: QualityTier) => void;
  onChangeLanguage: (lang: Language) => void;
  onClose: () => void;
}

function VolumeSliderCard({
  label,
  volume,
  muted,
  muteLabel,
  activeIcon,
  onToggleMute,
  onChangeVolume,
}: {
  label: string;
  volume: number;
  muted: boolean;
  muteLabel: string;
  activeIcon: GameIconName;
  onToggleMute: () => void;
  onChangeVolume: (val: number) => void;
}) {
  const pct = muted ? 0 : Math.round(volume * 100);
  return (
    <div className="game-panel-inset rounded-xl border border-amber-400/20 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold text-amber-50">
          <GameIcon
            name={muted ? 'soundOff' : activeIcon}
            className={`h-4 w-4 ${muted ? 'text-rose-300' : 'text-amber-300'}`}
          />
          <span>{label}</span>
        </span>
        <GameButton variant={muted ? 'rose' : 'emerald'} size="sm" onClick={onToggleMute}>
          <GameIcon name={muted ? 'soundOff' : 'soundOn'} className="h-3.5 w-3.5" />
          <span className="tabular-nums">{muted ? muteLabel : `${pct}%`}</span>
        </GameButton>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        aria-label={label}
        value={volume}
        onChange={(e) => onChangeVolume(Number(e.target.value))}
        style={{
          background: `linear-gradient(to right, #f59e0b 0%, #fbbf24 ${pct}%, #2a1e16 ${pct}%, #2a1e16 100%)`,
        }}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full border border-amber-400/25 accent-amber-400 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-amber-100 [&::-webkit-slider-thumb]:bg-amber-400 [&::-webkit-slider-thumb]:shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
      />
    </div>
  );
}

/** Modal dialog for audio volume/mute, auto-camera, bot chatter, quality tier, and language settings. */
export function SettingsModal({
  open,
  language,
  quality,
  audio,
  autoCamera,
  botChatterEnabled,
  fastForwardBots = false,
  autoEndTurn = false,
  autoDeclineBotTrades = false,
  nonBlockingTrades = false,
  showDiceRangePreview = false,
  passAndPlayGate = false,
  onChangeAudio,
  onChangeAutoCamera,
  onChangeBotChatter,
  onChangeFastForwardBots,
  onChangeAutoEndTurn,
  onChangeAutoDeclineBotTrades,
  onChangeNonBlockingTrades,
  onChangeShowDiceRangePreview,
  onChangePassAndPlayGate,
  onChangeQuality,
  onChangeLanguage,
  onClose,
}: SettingsModalProps) {
  const t = useT(language);

  return (
    <ModalDialog open={open} title={t.settingsTitle} onClose={onClose}>
      <div className="space-y-3.5 text-sm">
        <VolumeSliderCard
          label={t.sfxVolume}
          volume={audio.sfxVolume}
          muted={audio.sfxMuted}
          muteLabel={t.mute}
          activeIcon="soundOn"
          onToggleMute={() => onChangeAudio({ ...audio, sfxMuted: !audio.sfxMuted })}
          onChangeVolume={(val) => onChangeAudio({ ...audio, sfxVolume: val, sfxMuted: false })}
        />

        <VolumeSliderCard
          label={t.bgmVolume}
          volume={audio.bgmVolume}
          muted={audio.bgmMuted}
          muteLabel={t.mute}
          activeIcon="sparkle"
          onToggleMute={() => onChangeAudio({ ...audio, bgmMuted: !audio.bgmMuted })}
          onChangeVolume={(val) => onChangeAudio({ ...audio, bgmVolume: val, bgmMuted: false })}
        />

        <div className="space-y-2">
          <GameSwitch
            label={t.autoCamera}
            checked={autoCamera}
            onChange={onChangeAutoCamera}
            icon={<GameIcon name="camera" className="h-4 w-4 text-amber-300" />}
          />
          <GameSwitch
            label={t.botChatterToggle}
            checked={botChatterEnabled}
            onChange={onChangeBotChatter}
            icon={<GameIcon name="users" className="h-4 w-4 text-amber-300" />}
          />
          {onChangeFastForwardBots && (
            <GameSwitch
              label={t.settingsFastForwardBots}
              checked={fastForwardBots}
              onChange={onChangeFastForwardBots}
              icon={<GameIcon name="speed" className="h-4 w-4 text-amber-300" />}
            />
          )}
          {onChangeAutoEndTurn && (
            <GameSwitch
              label={t.settingsAutoEndTurn}
              checked={autoEndTurn}
              onChange={onChangeAutoEndTurn}
              icon={<GameIcon name="check" className="h-4 w-4 text-amber-300" />}
            />
          )}
          {onChangeAutoDeclineBotTrades && (
            <GameSwitch
              label={t.settingsAutoDeclineBotTrades}
              checked={autoDeclineBotTrades}
              onChange={onChangeAutoDeclineBotTrades}
              icon={<GameIcon name="trade" className="h-4 w-4 text-amber-300" />}
            />
          )}
          {onChangeNonBlockingTrades && (
            <GameSwitch
              label={t.settingsNonBlockingTrades}
              checked={nonBlockingTrades}
              onChange={onChangeNonBlockingTrades}
              icon={<GameIcon name="scroll" className="h-4 w-4 text-amber-300" />}
            />
          )}
          {onChangeShowDiceRangePreview && (
            <GameSwitch
              label={t.settingsDiceRangePreview}
              checked={showDiceRangePreview}
              onChange={onChangeShowDiceRangePreview}
              icon={<GameIcon name="dice" className="h-4 w-4 text-amber-300" />}
            />
          )}
          {onChangePassAndPlayGate && (
            <GameSwitch
              label={t.settingsPassAndPlayGate}
              checked={passAndPlayGate}
              onChange={onChangePassAndPlayGate}
              testId="settings-pass-play-gate"
              icon={<GameIcon name="users" className="h-4 w-4 text-amber-300" />}
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="game-panel-inset rounded-xl border border-amber-400/20 p-3">
            <div className="mb-2 text-[11px] font-bold tracking-[0.14em] text-amber-300/80 uppercase">
              {t.quality}
            </div>
            <div className="flex gap-1.5">
              {QUALITY_TIERS.map((q) => (
                <GameButton
                  key={q}
                  variant={quality === q ? 'gold' : 'wood'}
                  size="sm"
                  onClick={() => onChangeQuality(q)}
                  className="flex-1"
                >
                  {q === 'low' ? t.qualityLow : q === 'medium' ? t.qualityMedium : t.qualityHigh}
                </GameButton>
              ))}
            </div>
          </div>

          <div className="game-panel-inset rounded-xl border border-amber-400/20 p-3">
            <div className="mb-2 text-[11px] font-bold tracking-[0.14em] text-amber-300/80 uppercase">
              {t.language}
            </div>
            <div className="flex gap-1.5">
              {(['vi', 'en'] as const).map((lang) => (
                <GameButton
                  key={lang}
                  variant={language === lang ? 'gold' : 'wood'}
                  size="sm"
                  onClick={() => onChangeLanguage(lang)}
                  className="flex-1 uppercase"
                >
                  {lang === 'vi' ? 'VI' : 'EN'}
                </GameButton>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
