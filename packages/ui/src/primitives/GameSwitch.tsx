import type { ReactNode } from 'react';

/** Props for the accessible brass-and-emerald tabletop toggle switch. */
export interface GameSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  testId?: string;
  icon?: ReactNode;
  className?: string;
}

/** Accessible binary switch backed by native <input type="checkbox" switch> with cross-browser track styling. */
export function GameSwitch({
  label,
  checked,
  onChange,
  disabled = false,
  testId,
  icon,
  className = '',
}: GameSwitchProps) {
  const switchAttrs = { switch: '' } as Record<string, string>;
  return (
    <label
      className={`game-switch w-full rounded-xl border border-amber-400/15 bg-[#120d0a]/70 px-3 py-2.5 text-sm text-amber-50 transition-colors hover:border-amber-400/35 ${
        disabled ? 'cursor-not-allowed opacity-55' : ''
      } ${className}`.trim()}
    >
      <span className="flex min-w-0 items-center gap-2 font-medium">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          role="switch"
          aria-checked={checked}
          {...switchAttrs}
          data-testid={testId}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="game-switch-track peer-focus-visible:outline-2 peer-focus-visible:outline-amber-400 peer-focus-visible:outline-offset-2"
        >
          <span className="game-switch-thumb" />
        </span>
      </span>
    </label>
  );
}
