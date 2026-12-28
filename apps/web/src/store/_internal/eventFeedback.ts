import type { DomainEvent, GameState, Language } from '@bil/engine';
import { getBoardConfig } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import {
  type ActiveBanner,
  type ActiveCardOverlay,
  translateTradeRejectReason,
  UI_COPY,
} from '@bil/ui';

export type BotChatterMood = 'buy' | 'auction' | 'build' | 'jail' | 'trade' | 'rent';

export interface EventFeedback {
  nextCard: ActiveCardOverlay;
  banner: {
    kind: NonNullable<ActiveBanner>['kind'];
    text: string;
    tone: NonNullable<ActiveBanner>['tone'];
  } | null;
  chatter: { playerId: string; mood: BotChatterMood } | null;
}

type BannerPayload = NonNullable<EventFeedback['banner']>;
type BannerContext = { lang: Language; currencySymbol: string };
type BannerBuilder = (ev: never, ctx: BannerContext) => BannerPayload | null;

const BANNER_HANDLERS: Partial<Record<DomainEvent['type'], BannerBuilder>> = {
  DICE_ROLLED: (ev: Extract<DomainEvent, { type: 'DICE_ROLLED' }>, { lang }) =>
    ev.isDoubles
      ? {
          kind: 'doubles',
          text: UI_COPY[lang].doublesBanner,
          tone: 'amber',
        }
      : null,
  MONOPOLY_COMPLETED: (_ev, { lang }) => ({
    kind: 'monopoly',
    text: UI_COPY[lang].monopolyBanner,
    tone: 'emerald',
  }),
  SENT_TO_JAIL: (_ev, { lang }) => ({
    kind: 'jail',
    text: UI_COPY[lang].sentToJailBanner,
    tone: 'rose',
  }),
  RELEASED_FROM_JAIL: (_ev, { lang }) => ({
    kind: 'released',
    text: UI_COPY[lang].releasedFromJailBanner,
    tone: 'sky',
  }),
  FREE_PARKING_COLLECTED: (
    ev: Extract<DomainEvent, { type: 'FREE_PARKING_COLLECTED' }>,
    { lang, currencySymbol },
  ) => ({
    kind: 'freeParking',
    text: `${UI_COPY[lang].freeParkingBanner} ${formatMoney(ev.amount, currencySymbol, { signed: true })}`,
    tone: 'emerald',
  }),
  TRADE_ACCEPTED: (_ev, { lang }) => ({
    kind: 'saved',
    text: UI_COPY[lang].tradeAcceptedBanner,
    tone: 'emerald',
  }),
  TRADE_REJECTED: (ev: Extract<DomainEvent, { type: 'TRADE_REJECTED' }>, { lang }) => {
    const reasonText = translateTradeRejectReason(ev.reason, lang);
    return {
      kind: 'jail',
      text: `${UI_COPY[lang].tradeRejectedBanner}${reasonText ? ` (${reasonText})` : ''}`,
      tone: 'rose',
    };
  },
  TRADE_CANCELLED: (_ev, { lang }) => ({
    kind: 'released',
    text: UI_COPY[lang].tradeCancelledBanner,
    tone: 'sky',
  }),
  PROPERTY_MORTGAGED: (
    ev: Extract<DomainEvent, { type: 'PROPERTY_MORTGAGED' }>,
    { lang, currencySymbol },
  ) => ({
    kind: 'released',
    text: `${UI_COPY[lang].mortgagedBanner} (${formatMoney(ev.amount, currencySymbol, { signed: true })})`,
    tone: 'sky',
  }),
  PROPERTY_UNMORTGAGED: (
    ev: Extract<DomainEvent, { type: 'PROPERTY_UNMORTGAGED' }>,
    { lang, currencySymbol },
  ) => ({
    kind: 'saved',
    text: `${UI_COPY[lang].unmortgagedBanner} (${formatMoney(-ev.cost, currencySymbol)})`,
    tone: 'emerald',
  }),
  HOUSE_SOLD: (ev: Extract<DomainEvent, { type: 'HOUSE_SOLD' }>, { lang, currencySymbol }) => ({
    kind: 'doubles',
    text: `${UI_COPY[lang].houseSoldBanner} (${formatMoney(ev.refund, currencySymbol, { signed: true })})`,
    tone: 'amber',
  }),
};

function getChatterForEvent(
  ev: DomainEvent,
  state: GameState,
): { playerId: string; mood: BotChatterMood } | null {
  let target: { playerId: string; mood: BotChatterMood } | null = null;
  if (ev.type === 'SENT_TO_JAIL') target = { playerId: ev.playerId, mood: 'jail' };
  else if (ev.type === 'PROPERTY_BOUGHT') target = { playerId: ev.playerId, mood: 'buy' };
  else if (ev.type === 'HOUSE_BUILT') target = { playerId: ev.playerId, mood: 'build' };
  else if (ev.type === 'RENT_PAID') target = { playerId: ev.fromPlayerId, mood: 'rent' };

  if (!target) return null;
  const player = state.players.find((pl) => pl.id === target.playerId);
  return player?.isBot ? target : null;
}

function updateCardOverlay(
  ev: DomainEvent,
  state: GameState,
  currentCard: ActiveCardOverlay,
  localPlayerId: string | null,
): ActiveCardOverlay {
  if (ev.type === 'CARD_DRAWN') {
    const player = state.players.find((pl) => pl.id === ev.playerId);
    const nonBlocking = Boolean(player?.isBot || (localPlayerId && ev.playerId !== localPlayerId));
    return {
      deck: ev.deck,
      text: ev.text,
      playerName: player?.name ?? ev.playerId,
      isBot: nonBlocking,
    };
  }
  return ev.type === 'TURN_ENDED' ? null : currentCard;
}

export function deriveEventFeedback(
  events: readonly DomainEvent[],
  state: GameState,
  lang: Language,
  currentCard: ActiveCardOverlay,
  localPlayerId: string | null = null,
): EventFeedback {
  const ctx: BannerContext = { lang, currencySymbol: getBoardConfig(state.mapId).currencySymbol };
  let nextCard: ActiveCardOverlay = currentCard;
  let banner: BannerPayload | null = null;
  let chatter: { playerId: string; mood: BotChatterMood } | null = null;

  for (const ev of events) {
    nextCard = updateCardOverlay(ev, state, nextCard, localPlayerId);
    const handler = BANNER_HANDLERS[ev.type];
    banner = (handler ? handler(ev as never, ctx) : null) ?? banner;
    chatter = getChatterForEvent(ev, state) ?? chatter;
  }

  return { nextCard, banner, chatter };
}
