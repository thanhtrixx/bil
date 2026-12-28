import { getCardSuitSymbol, isRedCardSuit, type StandardCard } from '@bil/game-core';
import {
  evaluateXiDachHand,
  type XiDachHandEvaluation,
  type XiDachPlayerView,
} from '@bil/game-xi-dach';
import { clamp } from '@bil/shared';
import {
  formatXiDachDelta,
  formatXiDachRank,
  getXiDachDealerZoneState,
  XI_DACH_HIDDEN_SLOT_KEYS,
  XI_DACH_OUTCOME_STYLE,
  type XiDachCopy,
} from './xiDachView';

const PEEK_TILT_CLASSES = ['-rotate-6', '-rotate-3', 'rotate-0', 'rotate-3', 'rotate-6'] as const;

function getPeekTiltClass(index: number, total: number): string {
  const centered = index - Math.floor((total - 1) / 2);
  const slot = clamp(centered + 2, 0, PEEK_TILT_CLASSES.length - 1);
  return PEEK_TILT_CLASSES[slot] ?? 'rotate-0';
}

function XiDachMiniCardFace({
  card,
  index,
  total,
}: {
  card: StandardCard;
  index: number;
  total: number;
}) {
  const suitSymbol = getCardSuitSymbol(card.suit);
  const inkClass = isRedCardSuit(card.suit) ? 'text-rose-700' : 'text-stone-900';
  const tilt = getPeekTiltClass(index, total);
  return (
    <span
      title={`${card.rank}${suitSymbol}`}
      className={`inline-flex h-8 w-6 shrink-0 select-none flex-col items-center justify-center rounded-md border border-stone-300/90 bg-gradient-to-br from-amber-50 via-white to-stone-200 font-black leading-none shadow-[0_3px_8px_rgba(0,0,0,0.45)] transition-transform duration-150 ease-out hover:z-10 hover:-translate-y-1.5 hover:rotate-0 hover:scale-110 ${tilt} ${inkClass}`}
    >
      <span className="text-[10px] tracking-tighter">{card.rank}</span>
      <span className="text-[9px]">{suitSymbol}</span>
    </span>
  );
}

/** Compact frosted dealer status pill sitting directly below the header without hiding center cards. */
export function XiDachDealerZone({
  t,
  view,
  localPlayerId,
}: {
  t: XiDachCopy;
  view: XiDachPlayerView;
  localPlayerId: string | null;
}) {
  const dealer = getXiDachDealerZoneState(view, localPlayerId);
  const hiddenSlots =
    !dealer.showFaceUp && dealer.count > 0 ? XI_DACH_HIDDEN_SLOT_KEYS.slice(0, dealer.count) : [];

  return (
    <section
      data-testid="xi-dach-dealer-hand"
      className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-amber-300/35 bg-stone-950/70 px-3 py-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.45)] backdrop-blur-md"
    >
      <span className="rounded-md border border-amber-300/60 bg-gradient-to-b from-amber-500/30 to-red-900/70 px-2 py-0.5 text-[10px] font-black tracking-wide text-amber-200 uppercase">
        {t.xiDachDealerBadge}
      </span>
      <span className="max-w-[9rem] truncate text-xs font-extrabold text-amber-50">
        {dealer.name || t.xiDachDealerBadge}
      </span>
      {dealer.count > 0 && (
        <span className="rounded-md bg-black/45 px-1.5 py-0.5 text-[11px] font-black text-amber-100 tabular-nums">
          {dealer.count}♠
        </span>
      )}
      {hiddenSlots.length > 0 && (
        <span role="img" aria-label={t.xiDachHiddenCard} className="flex items-center -space-x-1.5">
          {hiddenSlots.map((slotKey) => (
            <span
              key={slotKey}
              className="h-5 w-3.5 rounded-[3px] border border-amber-300/70 bg-gradient-to-br from-red-700 via-red-900 to-stone-950 shadow-sm"
            />
          ))}
        </span>
      )}
      {dealer.evaluation && (
        <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-black text-yellow-200 tabular-nums">
          {formatXiDachRank(dealer.evaluation, t)}
        </span>
      )}
    </section>
  );
}

/** Slim translucent pill for the local player's live hand, rank, wager, and peel-peek mini cards. */
export function XiDachMyHandZone({
  t,
  cards,
  evaluation,
  myBet,
}: {
  t: XiDachCopy;
  cards: readonly StandardCard[];
  evaluation: XiDachHandEvaluation;
  myBet: number;
}) {
  return (
    <section
      data-testid="xi-dach-my-hand"
      className="mx-auto inline-flex max-w-full flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-amber-300/45 bg-stone-950/75 px-3 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.48)] backdrop-blur-md"
    >
      <div className="flex items-center gap-1.5 text-[11px] font-black">
        <span className="text-amber-200">{t.xiDachPlayerBadge}</span>
        <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-yellow-200 tabular-nums">
          {formatXiDachRank(evaluation, t)}
        </span>
        <span className="rounded-md bg-red-950/85 px-2 py-0.5 text-amber-100 tabular-nums">
          {myBet} {t.xiDachChipsUnit}
        </span>
      </div>
      <div className="flex items-center -space-x-1 py-0.5">
        {cards.map((card, idx) => (
          <XiDachMiniCardFace key={card.id} card={card} index={idx} total={cards.length} />
        ))}
      </div>
    </section>
  );
}

/** Slim horizontally scrollable strip of revealed player rank and settlement delta pills. */
export function XiDachRevealedStrip({ view, t }: { view: XiDachPlayerView; t: XiDachCopy }) {
  const byId = new Map(view.lastSettlements.map((entry) => [entry.playerId, entry]));
  const bettors = view.players.filter((p) => p.id !== view.dealerId);
  if (bettors.length === 0) return null;

  return (
    <section
      data-testid="xi-dach-revealed-strip"
      className="flex w-full items-center justify-start gap-1.5 overflow-x-auto px-0.5 py-0.5 sm:justify-center"
    >
      {bettors.map((player) => {
        const cards = view.revealedHands?.[player.id] ?? [];
        const entry = byId.get(player.id);
        const ev =
          view.revealedEvals?.[player.id] ?? (cards.length > 0 ? evaluateXiDachHand(cards) : null);
        return (
          <div
            key={player.id}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200/30 bg-stone-950/75 px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-md"
          >
            <span className="max-w-[6.5rem] truncate text-amber-50">{player.name}</span>
            {ev && (
              <span className="font-black text-yellow-200 tabular-nums">
                {formatXiDachRank(ev, t)}
              </span>
            )}
            {entry && (
              <span
                className={`rounded-full border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${XI_DACH_OUTCOME_STYLE[entry.outcome]}`}
              >
                {formatXiDachDelta(entry.delta)}
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
}
