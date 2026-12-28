import type { ReactNode } from 'react';

/** Bầu Cua Tôm Cá mascot identifier for custom SVG folk-art rendering. */
export type BauCuaArtKind = 'bau' | 'cua' | 'tom' | 'ca' | 'ga' | 'nai';

/** Game crest identifier for illustrated tabletop lobby and header emblems. */
export type GameCrestKind = 'uno' | 'bau-cua' | 'lo-to' | 'tien-len' | 'xi-dach';

/** Props for rendering an illustrated Bầu Cua Tôm Cá mascot SVG medallion. */
export interface BauCuaMascotArtProps {
  kind: BauCuaArtKind;
  className?: string;
}

/** Props for rendering a stylized tabletop game crest SVG emblem. */
export interface GameCrestArtProps {
  kind: GameCrestKind;
  className?: string;
}

function BauGourdArt() {
  return (
    <>
      <circle cx="32" cy="32" r="28" fill="#064e3b" stroke="#fcd34d" strokeWidth="2.5" />
      <path d="M32 10c2 0 4 2 3 5-1 2-2 3-3 3s-2-1-3-3c-1-3 1-5 3-5Z" fill="#a16207" />
      <path d="M33 13c5-3 9-1 8 3-3 1-6 0-8-3Z" fill="#34d399" />
      <path
        d="M32 17c-5 0-8 4-7 9 1 3-6 7-6 15 0 7 6 12 13 12s13-5 13-12c0-8-7-12-6-15 1-5-2-9-7-9Z"
        fill="#22c55e"
        stroke="#dcfce7"
        strokeWidth="2"
      />
      <ellipse cx="26" cy="40" rx="3" ry="6" fill="#86efac" opacity="0.65" />
      <path d="M24 27h16" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="31" r="2.2" fill="#dc2626" />
    </>
  );
}

function CuaCrabArt() {
  return (
    <>
      <circle cx="32" cy="32" r="28" fill="#7f1d1d" stroke="#fcd34d" strokeWidth="2.5" />
      <g stroke="#fda4af" strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d="M18 35l-8 3-2 6" />
        <path d="M18 41l-8 4-1 5" />
        <path d="M46 35l8 3 2 6" />
        <path d="M46 41l8 4 1 5" />
      </g>
      <path
        d="M19 29c-6-5-9-11-5-16 3-3 8-2 8 2-3 1-3 5-1 7 2 1 5-1 5-4 3 4 1 9-4 11Z"
        fill="#ef4444"
        stroke="#fecaca"
        strokeWidth="1.5"
      />
      <path
        d="M45 29c6-5 9-11 5-16-3-3-8-2-8 2 3 1 3 5 1 7-2 1-5-1-5-4-3 4-1 9 4 11Z"
        fill="#ef4444"
        stroke="#fecaca"
        strokeWidth="1.5"
      />
      <ellipse cx="32" cy="38" rx="15" ry="11" fill="#dc2626" stroke="#fecaca" strokeWidth="2" />
      <circle cx="26" cy="27" r="3" fill="#fef3c7" />
      <circle cx="38" cy="27" r="3" fill="#fef3c7" />
      <circle cx="26" cy="27" r="1.4" fill="#1c1917" />
      <circle cx="38" cy="27" r="1.4" fill="#1c1917" />
      <path
        d="M27 40q5 4 10 0"
        stroke="#fef08a"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

function TomShrimpArt() {
  return (
    <>
      <circle cx="32" cy="32" r="28" fill="#7c2d12" stroke="#fcd34d" strokeWidth="2.5" />
      <path
        d="M21 20C14 14 12 11 10 10M24 19C18 12 19 9 18 7"
        stroke="#fed7aa"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M46 29c0-11-9-16-19-14-6 1-10 6-9 11 1 5 6 7 12 6 4-1 6 2 5 5-2 4-7 6-13 6l-6 6 9 1 4-4c11-1 17-8 17-17Z"
        fill="#fb923c"
        stroke="#ffedd5"
        strokeWidth="2"
      />
      <path
        d="M35 20l4 7M41 26l-1 8M39 36l-6 4"
        stroke="#9a3412"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="25" cy="22" r="2.2" fill="#1c1917" />
      <circle cx="25.7" cy="21.3" r="0.8" fill="#fff" />
      <path d="M18 46l-5 4 2-6M22 47l-2 5" stroke="#fdba74" strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

function CaFishArt() {
  return (
    <>
      <circle cx="32" cy="32" r="28" fill="#0c4a6e" stroke="#fcd34d" strokeWidth="2.5" />
      <path d="M44 32l11-9-3 9 3 9-11-9Z" fill="#f97316" stroke="#fef3c7" strokeWidth="1.8" />
      <path d="M26 20c4-6 12-6 14 0" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.6" />
      <ellipse cx="29" cy="32" rx="16" ry="11" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="2" />
      <path
        d="M28 21c-4 6-4 16 0 22M35 23c-3 5-3 13 0 18"
        stroke="#e0f2fe"
        strokeWidth="1.8"
        opacity="0.7"
        fill="none"
      />
      <path d="M27 32l6-4-1 8-5-4Z" fill="#fde047" />
      <circle cx="20" cy="30" r="2.8" fill="#fff" />
      <circle cx="19.4" cy="30" r="1.4" fill="#0f172a" />
      <path
        d="M14 34q3 2 5 0"
        stroke="#0c4a6e"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

function GaRoosterArt() {
  return (
    <>
      <circle cx="32" cy="32" r="28" fill="#78350f" stroke="#fcd34d" strokeWidth="2.5" />
      <path d="M28 16c-1-4 4-6 5-2 2-4 7-2 5 2 3-1 5 3 2 5H26c-2-2 0-5 2-5Z" fill="#dc2626" />
      <circle cx="32" cy="26" r="10" fill="#fef3c7" stroke="#fde68a" strokeWidth="2" />
      <path
        d="M22 39c0-5 4-8 10-8s10 3 10 8c0 9-4 14-10 14s-10-5-10-14Z"
        fill="#f59e0b"
        stroke="#fef3c7"
        strokeWidth="2"
      />
      <path d="M22 26l-7 2 7 3Z" fill="#f97316" />
      <path d="M23 31c-2 2-2 5 0 6 2-1 2-4 0-6Z" fill="#dc2626" />
      <circle cx="28" cy="25" r="2" fill="#1c1917" />
      <path
        d="M40 36c6-3 10-1 10 5-4 1-7 4-10 8"
        fill="#ea580c"
        stroke="#fef08a"
        strokeWidth="1.5"
      />
    </>
  );
}

function NaiStagArt() {
  return (
    <>
      <circle cx="32" cy="32" r="28" fill="#451a03" stroke="#fcd34d" strokeWidth="2.5" />
      <g stroke="#fde68a" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M25 22l-5-10m0 0l-4-2m4 2l3-4" />
        <path d="M39 22l5-10m0 0l4-2m-4 2l-3-4" />
      </g>
      <ellipse
        cx="20"
        cy="27"
        rx="5"
        ry="3"
        transform="rotate(-24 20 27)"
        fill="#d97706"
        stroke="#fef3c7"
        strokeWidth="1.5"
      />
      <ellipse
        cx="44"
        cy="27"
        rx="5"
        ry="3"
        transform="rotate(24 44 27)"
        fill="#d97706"
        stroke="#fef3c7"
        strokeWidth="1.5"
      />
      <path
        d="M32 22c-8 0-12 7-10 17 2 8 6 12 10 12s8-4 10-12c2-10-2-17-10-17Z"
        fill="#b45309"
        stroke="#fef3c7"
        strokeWidth="2"
      />
      <ellipse cx="32" cy="43" rx="6" ry="5" fill="#fef3c7" />
      <circle cx="32" cy="41.5" r="2.6" fill="#7c2d12" />
      <circle cx="26" cy="33" r="2.2" fill="#1c1917" />
      <circle cx="38" cy="33" r="2.2" fill="#1c1917" />
    </>
  );
}

const BAU_CUA_ART_RENDERERS: Record<BauCuaArtKind, () => ReactNode> = {
  bau: BauGourdArt,
  cua: CuaCrabArt,
  tom: TomShrimpArt,
  ca: CaFishArt,
  ga: GaRoosterArt,
  nai: NaiStagArt,
};

/** Render a unified folk-art SVG medallion for one of the six Bầu Cua Tôm Cá mascots. */
export function BauCuaMascotArt({ kind, className = 'h-12 w-12' }: BauCuaMascotArtProps) {
  const Art = BAU_CUA_ART_RENDERERS[kind];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none">
      <Art />
    </svg>
  );
}

function UnoCrest() {
  return (
    <>
      <rect
        x="10"
        y="14"
        width="26"
        height="36"
        rx="5"
        transform="rotate(-12 23 32)"
        fill="#ef4444"
        stroke="#fef3c7"
        strokeWidth="2.5"
      />
      <rect
        x="26"
        y="14"
        width="26"
        height="36"
        rx="5"
        transform="rotate(10 39 32)"
        fill="#f59e0b"
        stroke="#fef3c7"
        strokeWidth="2.5"
      />
      <ellipse cx="39" cy="32" rx="9" ry="13" transform="rotate(10 39 32)" fill="#0c0a09" />
      <path d="M35 32l4-6 4 6-4 6-4-6Z" fill="#fde047" />
    </>
  );
}

function BauCuaCrest() {
  return (
    <>
      <rect
        x="11"
        y="14"
        width="24"
        height="24"
        rx="5"
        transform="rotate(-10 23 26)"
        fill="#fef3c7"
        stroke="#f59e0b"
        strokeWidth="2.5"
      />
      <rect
        x="29"
        y="24"
        width="24"
        height="24"
        rx="5"
        transform="rotate(12 41 36)"
        fill="#fef3c7"
        stroke="#dc2626"
        strokeWidth="2.5"
      />
      <circle cx="19" cy="22" r="2.6" fill="#dc2626" />
      <circle cx="27" cy="30" r="2.6" fill="#dc2626" />
      <circle cx="41" cy="36" r="3" fill="#059669" />
      <circle cx="35" cy="30" r="2.2" fill="#dc2626" />
      <circle cx="47" cy="42" r="2.2" fill="#dc2626" />
    </>
  );
}

function LoToCrest() {
  return (
    <>
      <rect
        x="10"
        y="18"
        width="44"
        height="30"
        rx="6"
        fill="#fef3c7"
        stroke="#f59e0b"
        strokeWidth="2.5"
      />
      <rect x="15" y="23" width="34" height="6" rx="2" fill="#dc2626" />
      <circle cx="22" cy="38" r="5" fill="#10b981" />
      <circle cx="34" cy="38" r="5" fill="#f59e0b" />
      <circle cx="46" cy="38" r="5" fill="#e11d48" />
    </>
  );
}

function TienLenCrest() {
  return (
    <>
      <rect
        x="12"
        y="12"
        width="26"
        height="38"
        rx="5"
        transform="rotate(-10 25 31)"
        fill="#f8fafc"
        stroke="#10b981"
        strokeWidth="2.5"
      />
      <rect
        x="26"
        y="14"
        width="26"
        height="38"
        rx="5"
        transform="rotate(8 39 33)"
        fill="#fef3c7"
        stroke="#f59e0b"
        strokeWidth="2.5"
      />
      <path
        d="M39 24c4 4 7 6 7 10 0 3-2 5-5 5-1 0-2-1-2-1s-1 1-2 1c-3 0-5-2-5-5 0-4 3-6 7-10Z"
        fill="#dc2626"
      />
    </>
  );
}

function XiDachCrest() {
  return (
    <>
      <rect
        x="14"
        y="10"
        width="36"
        height="44"
        rx="6"
        fill="#b91c1c"
        stroke="#fde047"
        strokeWidth="2.8"
      />
      <circle cx="32" cy="32" r="10" fill="#fbbf24" stroke="#fef3c7" strokeWidth="2" />
      <path
        d="M32 25l2.5 5 5.5.8-4 3.9 1 5.3-5-2.6-5 2.6 1-5.3-4-3.9 5.5-.8L32 25Z"
        fill="#7f1d1d"
      />
    </>
  );
}

const GAME_CREST_RENDERERS: Record<GameCrestKind, () => ReactNode> = {
  uno: UnoCrest,
  'bau-cua': BauCuaCrest,
  'lo-to': LoToCrest,
  'tien-len': TienLenCrest,
  'xi-dach': XiDachCrest,
};

/** Render a unified stylized SVG emblem representing one of BIL's tabletop games. */
export function GameCrestArt({ kind, className = 'h-9 w-9' }: GameCrestArtProps) {
  const Crest = GAME_CREST_RENDERERS[kind];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none">
      <Crest />
    </svg>
  );
}
