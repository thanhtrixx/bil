import {
  type BoardConfig,
  type DomainEvent,
  type GameState,
  getBoardConfig,
  type Language,
  type TradeOffer,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import type { UI_COPY } from '../../i18n/translations';
import type { LogCategory } from '../../types';

/** Formatted activity-log row produced from a single engine DomainEvent. */
export interface FormattedEventEntry {
  text: string;
  category: Exclude<LogCategory, 'all'>;
  playerIds: string[];
  tileIndex?: number;
}

/** Shared localization and entity-name lookup context passed to domain event formatters. */
export interface EventFormatContext {
  board: BoardConfig;
  lang: Language;
  state: GameState;
  t: (typeof UI_COPY)[Language];
  nameOf: (id: string) => string;
  tileName: (idx: number) => string;
}

/** Select the Vietnamese or English copy string based on active language context. */
export function bi(ctx: EventFormatContext, vi: string, en: string): string {
  return ctx.lang === 'vi' ? vi : en;
}

function formatJailCardsLabel(count: number, lang: Language): string {
  return lang === 'vi' ? `${count} thẻ ra tù` : `${count} jail card(s)`;
}

function joinTileNames(indices: readonly number[], board: BoardConfig, lang: Language): string {
  return indices.map((idx) => board.tiles[idx]?.name[lang] ?? `#${idx}`).join(', ');
}

function formatTradeSide(
  cash: number,
  tileIndices: readonly number[],
  jailCards: number,
  board: BoardConfig,
  lang: Language,
): string {
  const parts: string[] = [];
  if (cash > 0) parts.push(formatMoney(cash, board.currencySymbol));
  if (tileIndices.length > 0) parts.push(joinTileNames(tileIndices, board, lang));
  if (jailCards > 0) parts.push(formatJailCardsLabel(jailCards, lang));
  return parts.length > 0 ? parts.join(' + ') : formatMoney(0, board.currencySymbol);
}

/** Format both sides of a completed trade offer as a compact inline summary string. */
export function formatTradeSummary(offer: TradeOffer, state: GameState, lang: Language): string {
  const board = getBoardConfig(state.mapId);
  const left = formatTradeSide(
    offer.offerCash,
    offer.offerTileIndices,
    offer.offerJailCards,
    board,
    lang,
  );
  const right = formatTradeSide(
    offer.requestCash,
    offer.requestTileIndices,
    offer.requestJailCards,
    board,
    lang,
  );
  return `(${left} ↔ ${right})`;
}

/** Bilingual labels explaining why a player was sent to Jail. */
export const JAIL_REASON_COPY: Record<
  Extract<DomainEvent, { type: 'SENT_TO_JAIL' }>['reason'],
  { vi: string; en: string }
> = {
  three_doubles: { vi: 'do tung 3 lần đôi', en: 'for rolling 3 doubles' },
  card: { vi: 'theo thẻ rút', en: 'by card' },
  tile: { vi: 'từ ô Vào Tù', en: 'from Go To Jail' },
};

/** Bilingual labels explaining how a player was released from Jail. */
export const RELEASE_METHOD_COPY: Record<
  Extract<DomainEvent, { type: 'RELEASED_FROM_JAIL' }>['method'],
  { vi: string; en: string }
> = {
  doubles: { vi: 'tung được đôi', en: 'rolling doubles' },
  card: { vi: 'dùng thẻ Ra Tù', en: 'using Jail Card' },
  fine: { vi: 'nộp phạt', en: 'paying fine' },
  third_turn_fine: { vi: 'nộp phạt', en: 'paying fine' },
};

/** Bilingual labels summarizing a bot chatter event's mood category. */
export const BOT_MOOD_COPY: Record<
  Extract<DomainEvent, { type: 'BOT_CHAT' }>['mood'],
  { vi: string; en: string }
> = {
  buy: { vi: 'mua đất', en: 'buying' },
  auction: { vi: 'đấu giá', en: 'auction' },
  build: { vi: 'xây nhà', en: 'building' },
  jail: { vi: 'vào tù', en: 'jail' },
  trade: { vi: 'giao dịch', en: 'trading' },
  rent: { vi: 'thu tiền thuê', en: 'rent' },
};

/** Build player ID filter tags for debt/bankruptcy events with optional bank creditor. */
export function creditorIds(debtorId: string, creditorId: string): string[] {
  return creditorId === 'bank' ? [debtorId] : [debtorId, creditorId];
}

/** Resolve a localized display label for either the Bank or a creditor player ID. */
export function formatCreditorLabel(creditorId: string, ctx: EventFormatContext): string {
  if (creditorId === 'bank') return bi(ctx, 'Ngân hàng', 'Bank');
  return ctx.nameOf(creditorId);
}
