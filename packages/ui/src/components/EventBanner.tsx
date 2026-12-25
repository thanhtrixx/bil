import { GameIcon, type GameIconName } from '../primitives';
import type { ActiveBanner } from '../types';

/** Props for the transient tabletop event announcement ribbon. */
export interface EventBannerProps {
  banner: ActiveBanner;
}

const TONE_CLASSES: Record<NonNullable<ActiveBanner>['tone'], string> = {
  amber:
    'border-amber-400/85 bg-gradient-to-b from-amber-900/94 via-[#3a2611]/95 to-[#23170b]/96 text-amber-100 shadow-amber-500/25',
  emerald:
    'border-emerald-400/80 bg-gradient-to-b from-emerald-900/94 via-[#0f3126]/95 to-[#0b1f18]/96 text-emerald-100 shadow-emerald-500/25',
  rose: 'border-rose-400/85 bg-gradient-to-b from-rose-900/94 via-[#3f141d]/95 to-[#250b11]/96 text-rose-100 shadow-rose-500/25',
  sky: 'border-sky-400/80 bg-gradient-to-b from-sky-900/94 via-[#102b3d]/95 to-[#091a26]/96 text-sky-100 shadow-sky-500/25',
};

const ICON_BADGE_CLASSES: Record<NonNullable<ActiveBanner>['tone'], string> = {
  amber: 'border-amber-300/60 bg-amber-500/20 text-amber-200',
  emerald: 'border-emerald-300/60 bg-emerald-500/20 text-emerald-200',
  rose: 'border-rose-300/60 bg-rose-500/20 text-rose-200',
  sky: 'border-sky-300/60 bg-sky-500/20 text-sky-200',
};

const KIND_ICONS: Record<NonNullable<ActiveBanner>['kind'], GameIconName> = {
  doubles: 'dice',
  monopoly: 'crown',
  jail: 'jail',
  released: 'sparkle',
  freeParking: 'bank',
  saved: 'save',
};

/** Non-blocking brass-trimmed announcement ribbon for key turn events. */
export function EventBanner({ banner }: EventBannerProps) {
  if (!banner) return null;

  return (
    <div
      key={banner.id}
      className="animate-fade-slide-down pointer-events-none fixed top-16 left-1/2 z-30 w-max max-w-[min(92dvw,30rem)] -translate-x-1/2"
    >
      <div
        className={`game-panel flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 text-xs font-extrabold tracking-wide shadow-2xl ring-1 ring-amber-200/20 ring-inset sm:text-sm ${TONE_CLASSES[banner.tone]}`}
      >
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border shadow-inner ${ICON_BADGE_CLASSES[banner.tone]}`}
        >
          <GameIcon name={KIND_ICONS[banner.kind]} className="h-3.5 w-3.5" />
        </span>
        <span className="game-font-display">{banner.text}</span>
      </div>
    </div>
  );
}
