import type { HouseRulesConfig, Language } from '@bil/engine';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, GameSwitch } from '../../primitives';
import { MAX_TURN_OPTIONS } from './lobbyConstants';

const RULE_TOGGLES: ReadonlyArray<{
  key: 'fastMode' | 'freeParkingJackpot' | 'doubleGoOnExactLand';
  suffix: string;
  labelKey: 'fastMode' | 'freeParkingJackpot' | 'doubleGoOnExactLand';
  iconName: 'bolt' | 'bank' | 'sparkle';
  iconClass: string;
}> = [
  {
    key: 'fastMode',
    suffix: 'fast-mode',
    labelKey: 'fastMode',
    iconName: 'bolt',
    iconClass: 'h-3.5 w-3.5 text-amber-300',
  },
  {
    key: 'freeParkingJackpot',
    suffix: 'free-parking',
    labelKey: 'freeParkingJackpot',
    iconName: 'bank',
    iconClass: 'h-3.5 w-3.5 text-emerald-300',
  },
  {
    key: 'doubleGoOnExactLand',
    suffix: 'double-go',
    labelKey: 'doubleGoOnExactLand',
    iconName: 'sparkle',
    iconClass: 'h-3.5 w-3.5 text-amber-300',
  },
];

/** Props for the shared house-rules toggles and max-turns selector. */
export interface HouseRulesFieldsProps {
  houseRules: HouseRulesConfig;
  language: Language;
  disabled?: boolean;
  testIdPrefix?: string;
  showIcons?: boolean;
  variant?: 'lobby' | 'online';
  onChangeRule: (patch: Partial<HouseRulesConfig>) => void;
  onClickSound?: () => void;
}

function MaxTurnsOptionButton({
  label,
  ariaLabel,
  active,
  disabled,
  variant,
  onClick,
}: {
  label: string;
  ariaLabel: string;
  active: boolean;
  disabled: boolean;
  variant: 'lobby' | 'online';
  onClick: () => void;
}) {
  if (variant === 'online') {
    return (
      <GameButton
        variant={active ? 'gold' : 'ghost'}
        size="sm"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-pressed={active}
        onClick={onClick}
      >
        {label}
      </GameButton>
    );
  }
  const activeClass = active
    ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#211506] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_3px_rgba(0,0,0,0.4)]'
    : 'text-amber-100/75 hover:bg-amber-400/12 hover:text-amber-50';
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={active}
      onClick={onClick}
      className={`game-font-display min-w-[1.9rem] cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-55 ${activeClass}`}
    >
      {label}
    </button>
  );
}

/** Shared house-rules grid (3 boolean switches + max-turns selector) used by offline and online lobbies. */
export function HouseRulesFields({
  houseRules,
  language,
  disabled = false,
  testIdPrefix,
  showIcons = false,
  variant = 'lobby',
  onChangeRule,
  onClickSound,
}: HouseRulesFieldsProps) {
  const t = useT(language);
  const switchClass = variant === 'lobby' ? '!px-2.5 !py-1.5 !text-xs' : undefined;

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {RULE_TOGGLES.map((rule) => (
        <GameSwitch
          key={rule.key}
          testId={testIdPrefix ? `${testIdPrefix}-${rule.suffix}` : undefined}
          label={t[rule.labelKey]}
          checked={houseRules[rule.key]}
          disabled={disabled}
          onChange={(checked) => {
            onChangeRule({ [rule.key]: checked });
            onClickSound?.();
          }}
          icon={
            showIcons ? <GameIcon name={rule.iconName} className={rule.iconClass} /> : undefined
          }
          className={switchClass}
        />
      ))}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/15 bg-[#120d0a]/70 px-2.5 py-1.5 text-xs text-amber-50">
        <span className="flex min-w-0 items-center gap-1.5 font-medium">
          {showIcons && <GameIcon name="speed" className="h-3.5 w-3.5 text-amber-300" />}
          <span className="truncate">{t.maxTurnsLabel}</span>
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {MAX_TURN_OPTIONS.map((opt) => (
            <MaxTurnsOptionButton
              key={opt.label}
              label={opt.label}
              ariaLabel={
                opt.value === null ? t.maxTurnsUnlimited : `${opt.value} ${t.maxTurnsCount}`
              }
              active={houseRules.maxTurns === opt.value}
              disabled={disabled}
              variant={variant}
              onClick={() => {
                onChangeRule({ maxTurns: opt.value });
                onClickSound?.();
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
