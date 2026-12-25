import { COLOR_GROUP_HEX, type TileConfig } from '@bil/engine';
import type { ReactNode } from 'react';

/** Props for the ivory parchment Monopoly Title Deed card shell. */
export interface TitleDeedCardProps {
  tile?: TileConfig;
  colorHex?: string;
  eyebrow?: string;
  title: string;
  priceBadge?: ReactNode;
  children?: ReactNode;
  mortgaged?: boolean;
  mortgagedLabel?: string;
  compact?: boolean;
  className?: string;
}

function resolveDeedHeaderColor(tile?: TileConfig, overrideHex?: string): string {
  if (overrideHex) return overrideHex;
  if (!tile) return '#5c4033';
  if (tile.kind === 'street') return COLOR_GROUP_HEX[tile.group];
  if (tile.kind === 'station') return '#334155';
  if (tile.kind === 'utility') return '#0f766e';
  return '#5c4033';
}

/** Authentic ivory parchment Title Deed card with color-group banner and optional mortgaged rubber stamp. */
export function TitleDeedCard({
  tile,
  colorHex,
  eyebrow,
  title,
  priceBadge,
  children,
  mortgaged = false,
  mortgagedLabel = 'MORTGAGED',
  compact = false,
  className = '',
}: TitleDeedCardProps) {
  const headerHex = resolveDeedHeaderColor(tile, colorHex);
  const padClass = compact ? 'p-2.5' : 'p-3.5';
  const bannerPad = compact ? 'px-2.5 py-2' : 'px-3 py-2.5';

  return (
    <div
      className={`game-deed-paper relative overflow-hidden rounded-2xl ${padClass} ${className}`.trim()}
    >
      <div className="overflow-hidden rounded-xl border border-[#231b15]/25 bg-[#fbf5e6]/80">
        <div
          className={`relative border-b-2 border-[#231b15]/25 text-center text-white ${bannerPad}`}
          style={{
            background: `linear-gradient(180deg, ${headerHex}ee 0%, ${headerHex} 100%)`,
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent"
          />
          {eyebrow && (
            <div className="relative text-[10px] font-bold tracking-[0.16em] text-white/90 uppercase drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">
              {eyebrow}
            </div>
          )}
          <div
            className={`game-font-display relative leading-tight font-extrabold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] ${
              compact ? 'text-base' : 'text-lg'
            }`}
          >
            {title}
          </div>
          {priceBadge && <div className="relative mt-1 flex justify-center">{priceBadge}</div>}
        </div>

        {children && (
          <div className={`${compact ? 'p-2.5' : 'p-3'} text-[#231b15]`}>{children}</div>
        )}
      </div>

      {mortgaged && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#231b15]/10"
        >
          <span className="game-stamp animate-stamp-slam text-sm">{mortgagedLabel}</span>
        </div>
      )}
    </div>
  );
}
