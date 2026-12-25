import type { ButtonHTMLAttributes } from 'react';

/** Visual color variants mapped to tactile 3D button styles in index.css. */
export type GameButtonVariant = 'gold' | 'emerald' | 'sky' | 'rose' | 'wood' | 'ghost';

/** Standard sizing presets for tactile game buttons. */
export type GameButtonSize = 'sm' | 'md' | 'lg';

/** Props for the tactile 3D arcade-luxury button primitive. */
export interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GameButtonVariant;
  size?: GameButtonSize;
  pulse?: boolean;
}

const VARIANT_CLASSES: Record<GameButtonVariant, string> = {
  gold: 'game-btn-gold',
  emerald: 'game-btn-emerald',
  sky: 'game-btn-sky',
  rose: 'game-btn-rose',
  wood: 'game-btn-wood',
  ghost: 'game-btn-ghost',
};

const SIZE_CLASSES: Record<GameButtonSize, string> = {
  sm: 'rounded-lg px-2.5 py-1 text-xs',
  md: 'rounded-xl px-4 py-2 text-sm',
  lg: 'rounded-2xl px-6 py-3 text-base',
};

/** Render a tactile raised tabletop button with press depth, gloss, and optional reduced-motion pulse. */
export function GameButton({
  variant = 'wood',
  size = 'md',
  pulse = false,
  type = 'button',
  className = '',
  children,
  ...rest
}: GameButtonProps) {
  const pulseClass = pulse ? 'animate-dice-pulse' : '';
  return (
    <button
      type={type}
      className={`game-btn ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${pulseClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
