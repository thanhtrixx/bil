import type { CSSProperties } from 'react';

/** Visual color tone for a tabletop playing card surface. */
export type PlayingCardTone = 'red' | 'yellow' | 'green' | 'blue' | 'wild' | 'neutral';

/** Display size preset for a tabletop playing card. */
export type PlayingCardSize = 'sm' | 'md' | 'lg';

/** Props for rendering a tactile 2D playing card face or patterned BIL card back. */
export interface PlayingCardProps {
  label: string;
  cornerLabel?: string;
  sublabel?: string;
  tone: PlayingCardTone;
  size?: PlayingCardSize;
  faceDown?: boolean;
  playable?: boolean;
  selected?: boolean;
  disabled?: boolean;
  dealIndex?: number;
  ariaLabel?: string;
  testId?: string;
  onClick?: () => void;
  className?: string;
}

interface CardSizeStyle {
  card: string;
  corner: string;
  center: string;
  sub: string;
  backMark: string;
}

const CARD_SIZE_STYLES: Record<PlayingCardSize, CardSizeStyle> = {
  sm: {
    card: 'h-20 w-14 rounded-lg p-1',
    corner: 'text-[10px] leading-none',
    center: 'text-lg leading-none',
    sub: 'text-[8px] leading-tight',
    backMark: 'text-[10px]',
  },
  md: {
    card: 'h-28 w-20 rounded-xl p-1.5',
    corner: 'text-xs leading-none',
    center: 'text-2xl leading-none',
    sub: 'text-[9px] leading-tight',
    backMark: 'text-xs',
  },
  lg: {
    card: 'h-36 w-24 rounded-2xl p-2',
    corner: 'text-sm leading-none',
    center: 'text-3xl leading-none',
    sub: 'text-[10px] leading-tight',
    backMark: 'text-sm',
  },
};

interface CardToneStyle {
  surface: string;
  oval: string;
  centerText: string;
}

const CARD_TONE_STYLES: Record<PlayingCardTone, CardToneStyle> = {
  red: {
    surface: 'bg-gradient-to-br from-rose-500 via-red-600 to-red-800 border-rose-100/85 text-white',
    oval: 'bg-white/18 border-white/30',
    centerText: 'text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.55)]',
  },
  yellow: {
    surface:
      'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 border-amber-50/90 text-amber-950',
    oval: 'bg-white/30 border-amber-50/55',
    centerText: 'text-amber-950 drop-shadow-[0_1px_0_rgba(255,255,255,0.5)]',
  },
  green: {
    surface:
      'bg-gradient-to-br from-emerald-400 via-emerald-600 to-emerald-800 border-emerald-100/85 text-white',
    oval: 'bg-white/18 border-white/30',
    centerText: 'text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.55)]',
  },
  blue: {
    surface:
      'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-800 border-sky-100/85 text-white',
    oval: 'bg-white/18 border-white/30',
    centerText: 'text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.55)]',
  },
  wild: {
    surface:
      'bg-[conic-gradient(from_135deg_at_50%_50%,#ef4444_0deg,#f59e0b_90deg,#10b981_180deg,#2563eb_270deg,#ef4444_360deg)] border-amber-200/90 text-white',
    oval: 'bg-stone-950/78 border-amber-200/55',
    centerText: 'text-amber-100 drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]',
  },
  neutral: {
    surface:
      'bg-gradient-to-br from-amber-50 via-stone-100 to-stone-200 border-stone-300 text-stone-900',
    oval: 'bg-white/65 border-stone-300/70',
    centerText: 'text-stone-900',
  },
};

const CARD_BACK_SURFACE =
  'bg-[radial-gradient(circle_at_30%_25%,#3b2a1e_0%,#1c130d_62%,#0f0a07_100%)] border-amber-300/75 text-amber-200';

const CARD_BASE_CLASSES =
  'relative inline-flex shrink-0 select-none flex-col justify-between overflow-hidden border-2 font-black tracking-tight shadow-[0_6px_14px_rgba(0,0,0,0.42)] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300';

function getPlayingCardStateClass(
  playable: boolean,
  selected: boolean,
  disabled: boolean,
  interactive: boolean,
): string {
  const parts: string[] = [];
  if (selected) {
    parts.push(
      'animate-shimmer-sweep ring-2 ring-amber-200 shadow-[0_12px_24px_rgba(251,191,36,0.38)] -translate-y-3 z-20',
    );
  } else if (playable && !disabled) {
    parts.push(
      'ring-2 ring-emerald-300/90 hover:-translate-y-2 hover:ring-amber-300 focus-visible:-translate-y-2 cursor-pointer shadow-[0_8px_18px_rgba(0,0,0,0.45)]',
    );
  } else if (interactive && !disabled) {
    parts.push('hover:-translate-y-1 cursor-pointer');
  }
  if (disabled) {
    parts.push('opacity-55 cursor-not-allowed saturate-75');
  }
  return parts.join(' ');
}

function PlayingCardBack({ sizeStyle }: { sizeStyle: CardSizeStyle }) {
  return (
    <span className="flex h-full w-full items-center justify-center rounded-md border border-amber-300/40 bg-[repeating-linear-gradient(135deg,rgba(251,191,36,0.12)_0px,rgba(251,191,36,0.12)_3px,transparent_3px,transparent_9px)]">
      <span
        className={`rounded-full border border-amber-300/65 bg-stone-950/85 px-2 py-0.5 font-black tracking-widest text-amber-200 shadow-inner ${sizeStyle.backMark}`}
      >
        BIL
      </span>
    </span>
  );
}

function PlayingCardFace({
  label,
  cornerText,
  sublabel,
  sizeStyle,
  toneStyle,
}: {
  label: string;
  cornerText: string;
  sublabel?: string;
  sizeStyle: CardSizeStyle;
  toneStyle: CardToneStyle;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-1.5 inset-y-2.5 -rotate-12 rounded-[999px] border ${toneStyle.oval}`}
      />
      <span className={`relative z-10 self-start font-extrabold ${sizeStyle.corner}`}>
        {cornerText}
      </span>
      <span className="relative z-10 flex flex-col items-center justify-center text-center">
        <span className={`font-black ${sizeStyle.center} ${toneStyle.centerText}`}>{label}</span>
        {sublabel && (
          <span className={`mt-0.5 font-bold uppercase tracking-wider opacity-90 ${sizeStyle.sub}`}>
            {sublabel}
          </span>
        )}
      </span>
      <span className={`relative z-10 rotate-180 self-end font-extrabold ${sizeStyle.corner}`}>
        {cornerText}
      </span>
    </>
  );
}

/** Render a tactile 2D tabletop playing card with gloss oval, corner pips, or BIL patterned back. */
export function PlayingCard({
  label,
  cornerLabel,
  sublabel,
  tone,
  size = 'md',
  faceDown = false,
  playable = false,
  selected = false,
  disabled = false,
  dealIndex,
  ariaLabel,
  testId,
  onClick,
  className = '',
}: PlayingCardProps) {
  const sizeStyle = CARD_SIZE_STYLES[size];
  const toneStyle = CARD_TONE_STYLES[tone];
  const surfaceClass = faceDown ? CARD_BACK_SURFACE : toneStyle.surface;
  const stateClass = getPlayingCardStateClass(playable, selected, disabled, Boolean(onClick));
  const dealClass = dealIndex !== undefined ? 'animate-card-deal' : '';
  const dealStyle =
    dealIndex !== undefined
      ? ({ '--stagger-idx': Math.min(dealIndex, 12) } as CSSProperties)
      : undefined;
  const combinedClass =
    `${CARD_BASE_CLASSES} ${sizeStyle.card} ${surfaceClass} ${stateClass} ${dealClass} ${className}`.trim();

  const content = faceDown ? (
    <PlayingCardBack sizeStyle={sizeStyle} />
  ) : (
    <PlayingCardFace
      label={label}
      cornerText={cornerLabel ?? label}
      sublabel={sublabel}
      sizeStyle={sizeStyle}
      toneStyle={toneStyle}
    />
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || !onClick}
        aria-label={ariaLabel ?? label}
        aria-pressed={selected || undefined}
        data-testid={testId}
        style={dealStyle}
        className={combinedClass}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      role="img"
      aria-label={ariaLabel ?? label}
      data-testid={testId}
      style={dealStyle}
      className={combinedClass}
    >
      {content}
    </div>
  );
}
