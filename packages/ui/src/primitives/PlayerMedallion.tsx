import type { PlayerState, TokenKind } from '@bil/engine';
import { TokenIcon } from './GameIcons';

/** Props for rendering a circular player token medallion badge. */
export interface PlayerMedallionProps {
  player?: Pick<PlayerState, 'color' | 'token'>;
  color?: string;
  token?: TokenKind;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'flat' | 'glossy';
  className?: string;
}

const SIZE_CLASSES: Record<
  NonNullable<PlayerMedallionProps['size']>,
  { container: string; icon: string }
> = {
  xs: { container: 'h-5 w-5', icon: 'h-3 w-3' },
  sm: { container: 'h-6 w-6', icon: 'h-3.5 w-3.5' },
  md: { container: 'h-7 w-7', icon: 'h-3.5 w-3.5' },
  lg: { container: 'h-9 w-9', icon: 'h-4 w-4' },
  xl: { container: 'h-11 w-11', icon: 'h-5 w-5' },
};

/** Circular player color and token emblem badge used across HUD, modals, and trade panels. */
export function PlayerMedallion({
  player,
  color,
  token,
  size = 'sm',
  variant = 'flat',
  className = '',
}: PlayerMedallionProps) {
  const resolvedColor = color ?? player?.color;
  const resolvedToken = token ?? player?.token;
  if (!resolvedColor || !resolvedToken) return null;

  const { container, icon } = SIZE_CLASSES[size];
  const isGlossy = variant === 'glossy';
  const variantClass = isGlossy
    ? 'border-amber-100/60 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.5)]'
    : 'border-amber-200/55 shadow-sm';
  const iconClass = isGlossy ? `${icon} drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]` : icon;
  const bgStyle = isGlossy
    ? {
        background: `radial-gradient(circle at 32% 28%, ${resolvedColor} 0%, ${resolvedColor}cc 64%, #1a120d 100%)`,
      }
    : { backgroundColor: resolvedColor };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border text-white ${container} ${variantClass} ${className}`.trim()}
      style={bgStyle}
    >
      <TokenIcon token={resolvedToken} className={iconClass} />
    </span>
  );
}
