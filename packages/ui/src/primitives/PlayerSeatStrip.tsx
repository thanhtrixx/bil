import type { TokenKind } from '@bil/shared';
import { TokenIcon } from './GameIcons';

/** Seat metadata displayed in a compact horizontal multiplayer seat strip. */
export interface SeatStripItem {
  id: string;
  name: string;
  avatar: TokenKind;
  color: string;
  isActive: boolean;
  isLocal?: boolean;
  isBot?: boolean;
  connected?: boolean;
  badgeText?: string;
  alertText?: string;
  actionLabel?: string;
  actionTestId?: string;
  onAction?: () => void;
}

/** Props for rendering a horizontal strip of compact multiplayer seat cards. */
export interface PlayerSeatStripProps {
  seats: readonly SeatStripItem[];
  className?: string;
}

function SeatStatusPills({ seat }: { seat: SeatStripItem }) {
  const isOffline = seat.connected === false;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {seat.badgeText && (
        <span className="rounded-md bg-stone-800/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-100/90">
          {seat.badgeText}
        </span>
      )}
      {seat.alertText && (
        <span className="rounded-md border border-rose-300/60 bg-gradient-to-r from-rose-600 to-amber-500 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-white shadow-sm">
          {seat.alertText}
        </span>
      )}
      {seat.isBot && (
        <span className="rounded-md border border-sky-300/35 bg-sky-950/70 px-1 py-0.5 text-[9px] font-extrabold tracking-wider text-sky-200 uppercase">
          AI
        </span>
      )}
      {isOffline && (
        <span
          role="img"
          aria-label="offline"
          className="inline-block h-2 w-2 rounded-full bg-rose-400 ring-2 ring-rose-400/30"
        />
      )}
    </div>
  );
}

function PlayerSeatCard({ seat }: { seat: SeatStripItem }) {
  const isOffline = seat.connected === false;
  const frameClass = seat.isActive
    ? 'border-amber-300/90 bg-amber-950/45 shadow-[0_0_16px_rgba(251,191,36,0.28)]'
    : 'border-amber-200/18 bg-stone-900/75';
  const offlineClass = isOffline ? 'opacity-60' : '';

  return (
    <div
      data-active={seat.isActive ? 'true' : 'false'}
      className={`flex min-w-[144px] shrink-0 items-center gap-2 rounded-2xl border px-2.5 py-2 transition-all ${frameClass} ${offlineClass}`.trim()}
    >
      <span
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-100/45 text-white shadow-sm"
        style={{ backgroundColor: seat.color }}
      >
        <TokenIcon token={seat.avatar} className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1">
          <span className="truncate text-xs font-extrabold text-amber-50">{seat.name}</span>
          {seat.isLocal && (
            <span
              aria-hidden="true"
              className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
            />
          )}
        </div>
        <SeatStatusPills seat={seat} />
      </div>

      {seat.actionLabel && seat.onAction && (
        <button
          type="button"
          data-testid={seat.actionTestId}
          onClick={seat.onAction}
          className="shrink-0 cursor-pointer rounded-lg border border-rose-200/60 bg-gradient-to-b from-rose-500 to-rose-700 px-2 py-1 text-[10px] font-black text-white shadow-sm transition hover:brightness-110 active:translate-y-px"
        >
          {seat.actionLabel}
        </button>
      )}
    </div>
  );
}

/** Render a responsive horizontal strip of compact player seat cards with active-turn glow and actions. */
export function PlayerSeatStrip({ seats, className = '' }: PlayerSeatStripProps) {
  return (
    <div className={`flex w-full items-stretch gap-2 overflow-x-auto pb-1 ${className}`.trim()}>
      {seats.map((seat) => (
        <PlayerSeatCard key={seat.id} seat={seat} />
      ))}
    </div>
  );
}
