import type { HouseRulesConfig, Language } from '@bil/engine';
import { useT } from '../../i18n/translations';
import { GameIcon, GameSwitch } from '../../primitives';
import { MAX_TURN_OPTIONS } from './lobbyConstants';

const RULE_TOGGLES = [
  ['fastMode', 'fast-mode', 'bolt', 'text-amber-300'],
  ['freeParkingJackpot', 'free-parking', 'bank', 'text-emerald-300'],
  ['doubleGoOnExactLand', 'double-go', 'sparkle', 'text-amber-300'],
] as const;

const ACTIVE_PILL_CLASS =
  'bg-gradient-to-b from-amber-300 to-amber-500 text-[#211506] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_3px_rgba(0,0,0,0.4)]';
const INACTIVE_PILL_CLASS = 'text-amber-100/75 hover:bg-amber-400/12 hover:text-amber-50';

/** Props for the shared house-rules toggles and max-turns selector. */
export interface HouseRulesFieldsProps {
  houseRules: HouseRulesConfig;
  language: Language;
  disabled?: boolean;
  testIdPrefix?: string;
  showIcons?: boolean;
  onChangeRule: (patch: Partial<HouseRulesConfig>) => void;
  onClickSound?: () => void;
}

/** Shared house-rules grid (3 boolean switches + max-turns selector) used by offline and online lobbies. */
export function HouseRulesFields({
  houseRules,
  language,
  disabled = false,
  testIdPrefix,
  showIcons = false,
  onChangeRule,
  onClickSound,
}: HouseRulesFieldsProps) {
  const t = useT(language);

  const applyRule = (patch: Partial<HouseRulesConfig>) => {
    onChangeRule(patch);
    onClickSound?.();
  };

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {RULE_TOGGLES.map(([key, suffix, iconName, iconColor]) => (
        <GameSwitch
          key={key}
          testId={testIdPrefix ? `${testIdPrefix}-${suffix}` : undefined}
          label={t[key]}
          checked={houseRules[key]}
          disabled={disabled}
          onChange={(checked) => applyRule({ [key]: checked })}
          icon={
            showIcons ? (
              <GameIcon name={iconName} className={`h-3.5 w-3.5 ${iconColor}`} />
            ) : undefined
          }
          className="!px-2.5 !py-1.5 !text-xs"
        />
      ))}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/15 bg-[#120d0a]/70 px-2.5 py-1.5 text-xs text-amber-50">
        <span className="flex min-w-0 items-center gap-1.5 font-medium">
          {showIcons && <GameIcon name="speed" className="h-3.5 w-3.5 text-amber-300" />}
          <span className="truncate">{t.maxTurnsLabel}</span>
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {MAX_TURN_OPTIONS.map((opt) => {
            const active = houseRules.maxTurns === opt.value;
            const ariaLabel =
              opt.value === null ? t.maxTurnsUnlimited : `${opt.value} ${t.maxTurnsCount}`;
            return (
              <button
                key={opt.label}
                type="button"
                disabled={disabled}
                aria-label={ariaLabel}
                aria-pressed={active}
                onClick={() => applyRule({ maxTurns: opt.value })}
                className={`game-font-display min-w-[1.9rem] cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-55 ${active ? ACTIVE_PILL_CLASS : INACTIVE_PILL_CLASS}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
