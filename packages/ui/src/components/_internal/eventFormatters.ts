import {
  type BoardConfig,
  type DomainEvent,
  type GameState,
  getBoardConfig,
  type Language,
  type TradeOffer,
} from '@bil/engine';
import { UI_COPY } from '../../i18n/translations';
import type { LogCategory } from '../../types';

export interface FormattedEventEntry {
  text: string;
  category: Exclude<LogCategory, 'all'>;
  playerIds: string[];
  tileIndex?: number;
}

interface EventFormatContext {
  board: BoardConfig;
  lang: Language;
  state: GameState;
  t: (typeof UI_COPY)[Language];
  nameOf: (id: string) => string;
  tileName: (idx: number) => string;
}

function bi(ctx: EventFormatContext, vi: string, en: string): string {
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
  if (cash > 0) parts.push(`$${cash}`);
  if (tileIndices.length > 0) parts.push(joinTileNames(tileIndices, board, lang));
  if (jailCards > 0) parts.push(formatJailCardsLabel(jailCards, lang));
  return parts.length > 0 ? parts.join(' + ') : '$0';
}

function formatTradeSummary(offer: TradeOffer, state: GameState, lang: Language): string {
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

const JAIL_REASON_COPY: Record<
  Extract<DomainEvent, { type: 'SENT_TO_JAIL' }>['reason'],
  { vi: string; en: string }
> = {
  three_doubles: { vi: 'do tung 3 lần đôi', en: 'for rolling 3 doubles' },
  card: { vi: 'theo thẻ rút', en: 'by card' },
  tile: { vi: 'từ ô Vào Tù', en: 'from Go To Jail' },
};

const RELEASE_METHOD_COPY: Record<
  Extract<DomainEvent, { type: 'RELEASED_FROM_JAIL' }>['method'],
  { vi: string; en: string }
> = {
  doubles: { vi: 'tung được đôi', en: 'rolling doubles' },
  card: { vi: 'dùng thẻ Ra Tù', en: 'using Jail Card' },
  fine: { vi: 'nộp phạt', en: 'paying fine' },
  third_turn_fine: { vi: 'nộp phạt', en: 'paying fine' },
};

const BOT_MOOD_COPY: Record<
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

function creditorIds(debtorId: string, creditorId: string): string[] {
  return creditorId === 'bank' ? [debtorId] : [debtorId, creditorId];
}

function formatCreditorLabel(creditorId: string, ctx: EventFormatContext): string {
  if (creditorId === 'bank') return bi(ctx, 'Ngân hàng', 'Bank');
  return ctx.nameOf(creditorId);
}

function formatTradeRejectReason(
  reason: Extract<DomainEvent, { type: 'TRADE_REJECTED' }>['reason'],
  t: (typeof UI_COPY)[Language],
): string {
  if (reason === 'low_value') return ` — ${t.tradeRejectReasonLowValue}`;
  if (reason === 'protects_monopoly') return ` — ${t.tradeRejectReasonMonopoly}`;
  if (reason === 'not_for_sale') return ` — ${t.tradeRejectReasonNotForSale}`;
  if (reason === 'muted_proposer') return ` — ${t.tradeRejectReasonMuted}`;
  return '';
}

type EventFormatterMap = {
  [K in DomainEvent['type']]: (
    ev: Extract<DomainEvent, { type: K }>,
    ctx: EventFormatContext,
  ) => FormattedEventEntry;
};

const EVENT_FORMATTERS: EventFormatterMap = {
  GAME_STARTED: (_ev, ctx) => ({
    text: bi(
      ctx,
      `🎮 Bắt đầu ván đấu trên bản đồ ${ctx.board.name.vi}.`,
      `🎮 Game started on ${ctx.board.name.en}.`,
    ),
    category: 'other',
    playerIds: [],
  }),
  DICE_ROLLED: (ev, ctx) => {
    const doublesVi = ev.isDoubles ? ' (Đôi!)' : '';
    const doublesEn = ev.isDoubles ? ' (Doubles!)' : '';
    return {
      text: bi(
        ctx,
        `🎲 ${ctx.nameOf(ev.playerId)} tung được [${ev.dice[0]} + ${ev.dice[1]}]${doublesVi}.`,
        `🎲 ${ctx.nameOf(ev.playerId)} rolled [${ev.dice[0]} + ${ev.dice[1]}]${doublesEn}.`,
      ),
      category: 'movement',
      playerIds: [ev.playerId],
    };
  },
  PLAYER_MOVED: (ev, ctx) => ({
    text: bi(
      ctx,
      `🚶 ${ctx.nameOf(ev.playerId)} di chuyển tới ${ctx.tileName(ev.to)}.`,
      `🚶 ${ctx.nameOf(ev.playerId)} moved to ${ctx.tileName(ev.to)}.`,
    ),
    category: 'movement',
    playerIds: [ev.playerId],
    tileIndex: ev.to,
  }),
  PASSED_GO: (ev, ctx) => ({
    text: bi(
      ctx,
      `💵 ${ctx.nameOf(ev.playerId)} qua ô Xuất Phát và nhận $${ev.amount}.`,
      `💵 ${ctx.nameOf(ev.playerId)} passed GO and collected $${ev.amount}.`,
    ),
    category: 'movement',
    playerIds: [ev.playerId],
  }),
  PROPERTY_BOUGHT: (ev, ctx) => ({
    text: bi(
      ctx,
      `🏠 ${ctx.nameOf(ev.playerId)} đã mua ${ctx.tileName(ev.tileIndex)} với giá $${ev.price}.`,
      `🏠 ${ctx.nameOf(ev.playerId)} bought ${ctx.tileName(ev.tileIndex)} for $${ev.price}.`,
    ),
    category: 'build',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  AUCTION_STARTED: (ev, ctx) => ({
    text: bi(
      ctx,
      `🔨 Bắt đầu đấu giá ${ctx.tileName(ev.tileIndex)}.`,
      `🔨 Auction started for ${ctx.tileName(ev.tileIndex)}.`,
    ),
    category: 'auction',
    playerIds: [],
    tileIndex: ev.tileIndex,
  }),
  AUCTION_BID: (ev, ctx) => ({
    text: bi(
      ctx,
      `💰 ${ctx.nameOf(ev.playerId)} trả giá $${ev.amount} cho ${ctx.tileName(ev.tileIndex)}.`,
      `💰 ${ctx.nameOf(ev.playerId)} bid $${ev.amount} on ${ctx.tileName(ev.tileIndex)}.`,
    ),
    category: 'auction',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  AUCTION_PASSED: (ev, ctx) => ({
    text: bi(
      ctx,
      `⏭️ ${ctx.nameOf(ev.playerId)} bỏ qua đấu giá ${ctx.tileName(ev.tileIndex)}.`,
      `⏭️ ${ctx.nameOf(ev.playerId)} passed on ${ctx.tileName(ev.tileIndex)}.`,
    ),
    category: 'auction',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  AUCTION_WON: (ev, ctx) => ({
    text: bi(
      ctx,
      `🔨 ${ctx.nameOf(ev.playerId)} thắng đấu giá ${ctx.tileName(ev.tileIndex)} với giá $${ev.amount}.`,
      `🔨 ${ctx.nameOf(ev.playerId)} won auction for ${ctx.tileName(ev.tileIndex)} at $${ev.amount}.`,
    ),
    category: 'auction',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  AUCTION_NO_SALE: (ev, ctx) => ({
    text: bi(
      ctx,
      `🚫 Không có ai mua ${ctx.tileName(ev.tileIndex)} trong phiên đấu giá.`,
      `🚫 ${ctx.tileName(ev.tileIndex)} went unsold at auction.`,
    ),
    category: 'auction',
    playerIds: [],
    tileIndex: ev.tileIndex,
  }),
  RENT_PAID: (ev, ctx) => ({
    text: bi(
      ctx,
      `💸 ${ctx.nameOf(ev.fromPlayerId)} trả $${ev.amount} tiền thuê tại ${ctx.tileName(ev.tileIndex)} cho ${ctx.nameOf(ev.toPlayerId)}.`,
      `💸 ${ctx.nameOf(ev.fromPlayerId)} paid $${ev.amount} rent at ${ctx.tileName(ev.tileIndex)} to ${ctx.nameOf(ev.toPlayerId)}.`,
    ),
    category: 'rent',
    playerIds: [ev.fromPlayerId, ev.toPlayerId],
    tileIndex: ev.tileIndex,
  }),
  TAX_PAID: (ev, ctx) => ({
    text: bi(
      ctx,
      `🧾 ${ctx.nameOf(ev.playerId)} nộp thuế $${ev.amount} tại ${ctx.tileName(ev.tileIndex)}.`,
      `🧾 ${ctx.nameOf(ev.playerId)} paid $${ev.amount} tax at ${ctx.tileName(ev.tileIndex)}.`,
    ),
    category: 'rent',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  CARD_DRAWN: (ev, ctx) => ({
    text: `🃏 ${ctx.nameOf(ev.playerId)}: "${ev.text[ctx.lang]}"`,
    category: 'other',
    playerIds: [ev.playerId],
  }),
  HOUSE_BUILT: (ev, ctx) => {
    const unitVi = ev.houses === 5 ? 'Khách sạn' : `nhà cấp ${ev.houses}`;
    const unitEn = ev.houses === 5 ? 'a Hotel' : `house #${ev.houses}`;
    return {
      text: bi(
        ctx,
        `🏗️ ${ctx.nameOf(ev.playerId)} xây ${unitVi} tại ${ctx.tileName(ev.tileIndex)} ($${ev.cost}).`,
        `🏗️ ${ctx.nameOf(ev.playerId)} built ${unitEn} on ${ctx.tileName(ev.tileIndex)} ($${ev.cost}).`,
      ),
      category: 'build',
      playerIds: [ev.playerId],
      tileIndex: ev.tileIndex,
    };
  },
  HOUSE_SOLD: (ev, ctx) => ({
    text: bi(
      ctx,
      `🏚️ ${ctx.nameOf(ev.playerId)} bán nhà tại ${ctx.tileName(ev.tileIndex)} (thu về $${ev.refund}).`,
      `🏚️ ${ctx.nameOf(ev.playerId)} sold a building on ${ctx.tileName(ev.tileIndex)} (+$${ev.refund}).`,
    ),
    category: 'build',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  PROPERTY_MORTGAGED: (ev, ctx) => ({
    text: bi(
      ctx,
      `🏦 ${ctx.nameOf(ev.playerId)} thế chấp ${ctx.tileName(ev.tileIndex)} (+$${ev.amount}).`,
      `🏦 ${ctx.nameOf(ev.playerId)} mortgaged ${ctx.tileName(ev.tileIndex)} (+$${ev.amount}).`,
    ),
    category: 'build',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  PROPERTY_UNMORTGAGED: (ev, ctx) => ({
    text: bi(
      ctx,
      `✨ ${ctx.nameOf(ev.playerId)} chuộc lại ${ctx.tileName(ev.tileIndex)} (-$${ev.cost}).`,
      `✨ ${ctx.nameOf(ev.playerId)} unmortgaged ${ctx.tileName(ev.tileIndex)} (-$${ev.cost}).`,
    ),
    category: 'build',
    playerIds: [ev.playerId],
    tileIndex: ev.tileIndex,
  }),
  SENT_TO_JAIL: (ev, ctx) => {
    const reasonText = JAIL_REASON_COPY[ev.reason][ctx.lang];
    return {
      text: bi(
        ctx,
        `🚓 ${ctx.nameOf(ev.playerId)} bị đưa vào Tù (${reasonText}).`,
        `🚓 ${ctx.nameOf(ev.playerId)} was sent to Jail (${reasonText}).`,
      ),
      category: 'movement',
      playerIds: [ev.playerId],
    };
  },
  RELEASED_FROM_JAIL: (ev, ctx) => {
    const methodText = RELEASE_METHOD_COPY[ev.method][ctx.lang];
    return {
      text: bi(
        ctx,
        `🔓 ${ctx.nameOf(ev.playerId)} đã ra Tù (${methodText}).`,
        `🔓 ${ctx.nameOf(ev.playerId)} was released from Jail (${methodText}).`,
      ),
      category: 'movement',
      playerIds: [ev.playerId],
    };
  },
  TRADE_PROPOSED: (ev, ctx) => ({
    text: bi(
      ctx,
      `📨 ${ctx.nameOf(ev.fromPlayerId)} gửi đề nghị giao dịch tới ${ctx.nameOf(ev.toPlayerId)}.`,
      `📨 ${ctx.nameOf(ev.fromPlayerId)} proposed a trade to ${ctx.nameOf(ev.toPlayerId)}.`,
    ),
    category: 'trade',
    playerIds: [ev.fromPlayerId, ev.toPlayerId],
  }),
  TRADE_ACCEPTED: (ev, ctx) => {
    const summary = ev.offer ? ` ${formatTradeSummary(ev.offer, ctx.state, ctx.lang)}` : '';
    return {
      text: bi(
        ctx,
        `🤝 ${ctx.nameOf(ev.fromPlayerId)} và ${ctx.nameOf(ev.toPlayerId)} đã hoàn tất giao dịch${summary}.`,
        `🤝 ${ctx.nameOf(ev.fromPlayerId)} and ${ctx.nameOf(ev.toPlayerId)} completed a trade${summary}.`,
      ),
      category: 'trade',
      playerIds: [ev.fromPlayerId, ev.toPlayerId],
    };
  },
  TRADE_REJECTED: (ev, ctx) => {
    const reasonSuffix = formatTradeRejectReason(ev.reason, ctx.t);
    return {
      text: bi(
        ctx,
        `❌ ${ctx.nameOf(ev.toPlayerId)} từ chối đề nghị giao dịch từ ${ctx.nameOf(ev.fromPlayerId)}${reasonSuffix}.`,
        `❌ ${ctx.nameOf(ev.toPlayerId)} rejected trade from ${ctx.nameOf(ev.fromPlayerId)}${reasonSuffix}.`,
      ),
      category: 'trade',
      playerIds: [ev.fromPlayerId, ev.toPlayerId],
    };
  },
  TRADE_CANCELLED: (ev, ctx) => ({
    text: bi(
      ctx,
      `↩️ ${ctx.nameOf(ev.fromPlayerId)} đã huỷ đề nghị giao dịch với ${ctx.nameOf(ev.toPlayerId)}.`,
      `↩️ ${ctx.nameOf(ev.fromPlayerId)} cancelled trade with ${ctx.nameOf(ev.toPlayerId)}.`,
    ),
    category: 'trade',
    playerIds: [ev.fromPlayerId, ev.toPlayerId],
  }),
  DEBT_CREATED: (ev, ctx) => {
    const creditor = formatCreditorLabel(ev.creditorId, ctx);
    return {
      text: bi(
        ctx,
        `⚠️ ${ctx.nameOf(ev.debtorId)} đang nợ $${ev.amount} (${creditor}).`,
        `⚠️ ${ctx.nameOf(ev.debtorId)} owes $${ev.amount} to ${creditor}.`,
      ),
      category: 'rent',
      playerIds: creditorIds(ev.debtorId, ev.creditorId),
    };
  },
  DEBT_SETTLED: (ev, ctx) => ({
    text: bi(
      ctx,
      `✅ ${ctx.nameOf(ev.debtorId)} đã thanh toán hết khoản nợ $${ev.amount}.`,
      `✅ ${ctx.nameOf(ev.debtorId)} settled debt of $${ev.amount}.`,
    ),
    category: 'rent',
    playerIds: creditorIds(ev.debtorId, ev.creditorId),
  }),
  PLAYER_BANKRUPT: (ev, ctx) => ({
    text: bi(
      ctx,
      `💀 ${ctx.nameOf(ev.playerId)} đã tuyên bố phá sản!`,
      `💀 ${ctx.nameOf(ev.playerId)} declared bankruptcy!`,
    ),
    category: 'other',
    playerIds: creditorIds(ev.playerId, ev.creditorId),
  }),
  TURN_ENDED: (ev, ctx) => ({
    text: bi(
      ctx,
      `➡️ Lượt ${ev.turnNumber}: tới lượt ${ctx.nameOf(ev.nextPlayerId)}.`,
      `➡️ Turn ${ev.turnNumber}: ${ctx.nameOf(ev.nextPlayerId)}'s turn.`,
    ),
    category: 'other',
    playerIds: [ev.nextPlayerId],
  }),
  GAME_WON: (ev, ctx) => ({
    text: bi(
      ctx,
      `🏆 ${ctx.nameOf(ev.winnerId)} đã giành chiến thắng chung cuộc!`,
      `🏆 ${ctx.nameOf(ev.winnerId)} won the game!`,
    ),
    category: 'other',
    playerIds: [ev.winnerId],
  }),
  MONOPOLY_COMPLETED: (ev, ctx) => ({
    text: bi(
      ctx,
      `👑 ${ctx.nameOf(ev.playerId)} hoàn thành độc quyền nhóm ${ctx.t.colorGroupNames[ev.group]}!`,
      `👑 ${ctx.nameOf(ev.playerId)} completed the ${ctx.t.colorGroupNames[ev.group]} monopoly!`,
    ),
    category: 'build',
    playerIds: [ev.playerId],
  }),
  FREE_PARKING_COLLECTED: (ev, ctx) => ({
    text: bi(
      ctx,
      `🅿️ ${ctx.nameOf(ev.playerId)} nhận $${ev.amount} từ Quỹ Đỗ Xe Miễn Phí!`,
      `🅿️ ${ctx.nameOf(ev.playerId)} collected $${ev.amount} from Free Parking Pool!`,
    ),
    category: 'other',
    playerIds: [ev.playerId],
  }),
  BOT_CHAT: (ev, ctx) => {
    const moodLabel = BOT_MOOD_COPY[ev.mood][ctx.lang];
    return {
      text: bi(
        ctx,
        `💬 ${ctx.nameOf(ev.playerId)} bình luận (${moodLabel}).`,
        `💬 ${ctx.nameOf(ev.playerId)} chimed in (${moodLabel}).`,
      ),
      category: 'other',
      playerIds: [ev.playerId],
    };
  },
};

export function formatDomainEvent(
  ev: DomainEvent,
  state: GameState,
  lang: Language,
): FormattedEventEntry {
  const board = getBoardConfig(state.mapId);
  const ctx: EventFormatContext = {
    board,
    lang,
    state,
    t: UI_COPY[lang],
    nameOf: (id) => state.players.find((p) => p.id === id)?.name ?? id,
    tileName: (idx) => board.tiles[idx]?.name[lang] ?? `#${idx}`,
  };
  const formatter = EVENT_FORMATTERS[ev.type] as (
    event: DomainEvent,
    context: EventFormatContext,
  ) => FormattedEventEntry;
  return formatter(ev, ctx);
}
