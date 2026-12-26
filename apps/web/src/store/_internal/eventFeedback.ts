import type { DomainEvent, GameState, Language } from '@bil/engine';
import { getBoardConfig } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { type ActiveBanner, type ActiveCardOverlay, UI_COPY } from '@bil/ui';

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

const TRADE_REJECT_REASON_KEY = {
  low_value: 'tradeRejectReasonLowValue',
  protects_monopoly: 'tradeRejectReasonMonopoly',
  not_for_sale: 'tradeRejectReasonNotForSale',
  muted_proposer: 'tradeRejectReasonMuted',
} as const;

function localize(lang: Language, vi: string, en: string): string {
  return lang === 'vi' ? vi : en;
}

const BANNER_HANDLERS: Partial<Record<DomainEvent['type'], BannerBuilder>> = {
  DICE_ROLLED: (ev: Extract<DomainEvent, { type: 'DICE_ROLLED' }>, { lang }) =>
    ev.isDoubles
      ? {
          kind: 'doubles',
          text: localize(lang, '🎲 Tung Đôi! Thêm 1 lượt', '🎲 Doubles! Roll Again'),
          tone: 'amber',
        }
      : null,
  MONOPOLY_COMPLETED: (_ev, { lang }) => ({
    kind: 'monopoly',
    text: localize(lang, '👑 Độc Quyền Cụm Màu!', '👑 Color Monopoly Completed!'),
    tone: 'emerald',
  }),
  SENT_TO_JAIL: (_ev, { lang }) => ({
    kind: 'jail',
    text: localize(lang, '🔒 Vào Tù!', '🔒 Sent to Jail!'),
    tone: 'rose',
  }),
  RELEASED_FROM_JAIL: (_ev, { lang }) => ({
    kind: 'released',
    text: localize(lang, '🔓 Đã Ra Tù!', '🔓 Released from Jail!'),
    tone: 'sky',
  }),
  FREE_PARKING_COLLECTED: (
    ev: Extract<DomainEvent, { type: 'FREE_PARKING_COLLECTED' }>,
    { lang, currencySymbol },
  ) => ({
    kind: 'freeParking',
    text: `${localize(lang, '🅿️ Quỹ Bãi Đỗ', '🅿️ Free Parking')} ${formatMoney(ev.amount, currencySymbol, { signed: true })}`,
    tone: 'emerald',
  }),
  TRADE_ACCEPTED: (_ev, { lang }) => ({
    kind: 'saved',
    text: UI_COPY[lang].tradeAcceptedBanner,
    tone: 'emerald',
  }),
  TRADE_REJECTED: (ev: Extract<DomainEvent, { type: 'TRADE_REJECTED' }>, { lang }) => {
    const t = UI_COPY[lang];
    const key =
      ev.reason && ev.reason in TRADE_REJECT_REASON_KEY
        ? TRADE_REJECT_REASON_KEY[ev.reason as keyof typeof TRADE_REJECT_REASON_KEY]
        : null;
    return {
      kind: 'jail',
      text: `${t.tradeRejectedBanner}${key ? ` (${t[key]})` : ''}`,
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
