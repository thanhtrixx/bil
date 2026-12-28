import type { SoundEffectId } from '@bil/audio';
import { getCardSuitSymbol, isRedCardSuit, type StandardCard } from '@bil/game-core';
import type { PlayingCardTone } from '@bil/ui';

/** Presentation props mapped from a StandardCard for rendering with @bil/ui PlayingCard. */
export interface PlayingCardViewProps {
  label: string;
  cornerLabel: string;
  sublabel: string;
  tone: PlayingCardTone;
}

/** Convert a StandardCard into PlayingCard props (spades/clubs neutral, diamonds/hearts red). */
export function toPlayingCardProps(card: StandardCard): PlayingCardViewProps {
  const suitSymbol = getCardSuitSymbol(card.suit);
  return {
    label: `${card.rank}${suitSymbol}`,
    cornerLabel: card.rank,
    sublabel: suitSymbol,
    tone: isRedCardSuit(card.suit) ? 'red' : 'neutral',
  };
}

/** Map a list of domain events through a lookup table into @bil/audio SoundEffectId triggers. */
export function mapSimpleSfx<TEvent extends { readonly type: string }>(
  events: readonly TEvent[],
  table: Partial<Record<TEvent['type'], SoundEffectId | readonly SoundEffectId[]>>,
): SoundEffectId[] {
  const out: SoundEffectId[] = [];
  for (const event of events) {
    const mapped = table[event.type as TEvent['type']];
    if (!mapped) continue;
    if (Array.isArray(mapped)) out.push(...mapped);
    else out.push(mapped as SoundEffectId);
  }
  return out;
}
