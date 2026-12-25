import { COLOR_GROUP_HEX, type TileConfig } from '@bil/engine';

/** Props for a compact street color group indicator swatch. */
export interface ColorGroupDotProps {
  tile: TileConfig;
  sizeClass?: string;
}

/** Compact brass-trimmed color swatch representing a street color group or neutral tile. */
export function ColorGroupDot({ tile, sizeClass = 'h-2.5 w-2.5' }: ColorGroupDotProps) {
  const baseClass = `${sizeClass} shrink-0 rounded-sm border border-amber-200/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_1px_2px_rgba(0,0,0,0.45)]`;
  if (tile.kind === 'street') {
    return <span className={baseClass} style={{ backgroundColor: COLOR_GROUP_HEX[tile.group] }} />;
  }
  return <span className={`${baseClass} bg-stone-500`} />;
}
