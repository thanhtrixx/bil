import type {
  CardDeckType,
  ColorGroup,
  LocalizedText,
  MapId,
  TradeOffer,
  TradeRejectReason,
} from './types';

/** Immutable domain event emitted by applyCommand to drive 3D animations, audio SFX, and UI feeds. */
export type DomainEvent =
  | { type: 'GAME_STARTED'; mapId: MapId; seed: number }
  | { type: 'DICE_ROLLED'; playerId: string; dice: [number, number]; isDoubles: boolean }
  | {
      type: 'PLAYER_MOVED';
      playerId: string;
      from: number;
      to: number;
      steps: number;
      passedGo: boolean;
      reason: 'roll' | 'card' | 'jail';
    }
  | { type: 'PASSED_GO'; playerId: string; amount: number }
  | { type: 'PROPERTY_BOUGHT'; playerId: string; tileIndex: number; price: number }
  | { type: 'AUCTION_STARTED'; tileIndex: number }
  | { type: 'AUCTION_BID'; playerId: string; tileIndex: number; amount: number }
  | { type: 'AUCTION_PASSED'; playerId: string; tileIndex: number }
  | { type: 'AUCTION_WON'; playerId: string; tileIndex: number; amount: number }
  | { type: 'AUCTION_NO_SALE'; tileIndex: number }
  | {
      type: 'RENT_PAID';
      fromPlayerId: string;
      toPlayerId: string;
      tileIndex: number;
      amount: number;
    }
  | { type: 'TAX_PAID'; playerId: string; tileIndex: number; amount: number }
  | {
      type: 'CARD_DRAWN';
      playerId: string;
      deck: CardDeckType;
      cardId: string;
      text: LocalizedText;
    }
  | { type: 'HOUSE_BUILT'; playerId: string; tileIndex: number; houses: number; cost: number }
  | { type: 'HOUSE_SOLD'; playerId: string; tileIndex: number; houses: number; refund: number }
  | { type: 'PROPERTY_MORTGAGED'; playerId: string; tileIndex: number; amount: number }
  | { type: 'PROPERTY_UNMORTGAGED'; playerId: string; tileIndex: number; cost: number }
  | { type: 'SENT_TO_JAIL'; playerId: string; reason: 'tile' | 'three_doubles' | 'card' }
  | {
      type: 'RELEASED_FROM_JAIL';
      playerId: string;
      method: 'doubles' | 'fine' | 'card' | 'third_turn_fine';
    }
  | { type: 'TRADE_PROPOSED'; fromPlayerId: string; toPlayerId: string }
  | { type: 'TRADE_ACCEPTED'; fromPlayerId: string; toPlayerId: string; offer?: TradeOffer }
  | {
      type: 'TRADE_REJECTED';
      fromPlayerId: string;
      toPlayerId: string;
      offer?: TradeOffer;
      reason?: TradeRejectReason;
    }
  | { type: 'TRADE_CANCELLED'; fromPlayerId: string; toPlayerId: string }
  | { type: 'DEBT_CREATED'; debtorId: string; creditorId: string; amount: number; reason: string }
  | { type: 'DEBT_SETTLED'; debtorId: string; creditorId: string; amount: number }
  | { type: 'PLAYER_BANKRUPT'; playerId: string; creditorId: string }
  | { type: 'TURN_ENDED'; nextPlayerId: string; turnNumber: number }
  | { type: 'GAME_WON'; winnerId: string }
  | { type: 'MONOPOLY_COMPLETED'; playerId: string; group: ColorGroup; tileIndices: number[] }
  | { type: 'FREE_PARKING_COLLECTED'; playerId: string; amount: number }
  | {
      type: 'BOT_CHAT';
      playerId: string;
      mood: 'buy' | 'auction' | 'build' | 'jail' | 'trade' | 'rent';
    };
