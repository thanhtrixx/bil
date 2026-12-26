import { BOT_PERSONALITIES, MAP_IDS, TOKEN_KINDS } from '@bil/shared';
import { z } from 'zod';

/** Zod schema for supported UI/board localization codes. */
export const LanguageSchema = z.enum(['vi', 'en']);
/** Supported UI/board localization codes. */
export type Language = z.infer<typeof LanguageSchema>;

/** Zod schema for bilingual Vietnamese/English string pairs. */
export const LocalizedTextSchema = z.object({
  vi: z.string(),
  en: z.string(),
});
/** Bilingual Vietnamese/English string pair. */
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

/** Zod schema for playable Monopoly board edition identifiers. */
export const MapIdSchema = z.enum(MAP_IDS);
/** Identifier for playable Monopoly board editions. */
export type MapId = z.infer<typeof MapIdSchema>;

/** Zod schema for the 8 Monopoly street color groups. */
export const ColorGroupSchema = z.enum([
  'brown',
  'lightBlue',
  'pink',
  'orange',
  'red',
  'yellow',
  'green',
  'darkBlue',
]);
/** Street color group identifier on the 40-tile board. */
export type ColorGroup = z.infer<typeof ColorGroupSchema>;

/** Canonical board order of the 8 Monopoly street color groups. */
export const COLOR_GROUPS: readonly ColorGroup[] = ColorGroupSchema.options;

/** Canonical hex display color for each Monopoly street ColorGroup. */
export const COLOR_GROUP_HEX: Record<ColorGroup, string> = {
  brown: '#795548',
  lightBlue: '#38bdf8',
  pink: '#ec4899',
  orange: '#f97316',
  red: '#ef4444',
  yellow: '#eab308',
  green: '#16a34a',
  darkBlue: '#1d4ed8',
};

/** Zod schema for 3D player token mesh identifiers. */
export const TokenKindSchema = z.enum(TOKEN_KINDS);
/** 3D player token mesh identifier. */
export type TokenKind = z.infer<typeof TokenKindSchema>;

/** Zod schema for AI bot risk/spending personality profiles. */
export const BotPersonalitySchema = z.enum(BOT_PERSONALITIES);
/** AI bot risk/spending personality profile. */
export type BotPersonality = z.infer<typeof BotPersonalitySchema>;

/** Discriminator for the 10 Monopoly board tile categories. */
export type TileKind =
  | 'go'
  | 'street'
  | 'station'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'chest'
  | 'jail'
  | 'freeParking'
  | 'goToJail';

/** Common index, kind, and localized name fields shared by all board tiles. */
export interface BaseTileConfig {
  index: number;
  kind: TileKind;
  name: LocalizedText;
}

/** Purchasable color-group street tile with house cost and 6-tier rent schedule. */
export interface StreetTileConfig extends BaseTileConfig {
  kind: 'street';
  group: ColorGroup;
  price: number;
  houseCost: number;
  /** [base, 1 house, 2 houses, 3 houses, 4 houses, hotel] */
  rents: [number, number, number, number, number, number];
}

/** Purchasable railroad/station tile with rent scaling by number owned (1-4). */
export interface StationTileConfig extends BaseTileConfig {
  kind: 'station';
  price: number;
  /** [1 owned, 2 owned, 3 owned, 4 owned] */
  rents: [number, number, number, number];
}

/** Purchasable utility tile whose rent scales with dice roll (4x or 10x). */
export interface UtilityTileConfig extends BaseTileConfig {
  kind: 'utility';
  price: number;
}

/** Fixed-amount tax tile payable to the bank (or Free Parking jackpot). */
export interface TaxTileConfig extends BaseTileConfig {
  kind: 'tax';
  amount: number;
}

/** Non-purchasable action or corner tile (GO, Chance, Chest, Jail, Free Parking, Go To Jail). */
export interface SpecialTileConfig extends BaseTileConfig {
  kind: 'go' | 'chance' | 'chest' | 'jail' | 'freeParking' | 'goToJail';
}

/** Discriminated union of all board tile configurations. */
export type TileConfig =
  StreetTileConfig | StationTileConfig | UtilityTileConfig | TaxTileConfig | SpecialTileConfig;

/** Union of purchasable tile configurations (street, station, or utility). */
export type BuyableTileConfig = StreetTileConfig | StationTileConfig | UtilityTileConfig;

/** Zod schema for the two Monopoly card decks ('chance' | 'chest'). */
export const CardDeckTypeSchema = z.enum(['chance', 'chest']);
/** Identifier for the two Monopoly card decks ('chance' | 'chest'). */
export type CardDeckType = z.infer<typeof CardDeckTypeSchema>;

/** Discriminated union of deterministic Chance/Community Chest card effects. */
export type CardEffect =
  | { type: 'moveTo'; tileIndex: number; collectGo: boolean }
  | { type: 'moveNearest'; targetKind: 'station' | 'utility' }
  | { type: 'moveRelative'; delta: number }
  | { type: 'cashDelta'; amount: number }
  | { type: 'repairs'; perHouse: number; perHotel: number }
  | { type: 'collectFromEach'; amount: number }
  | { type: 'payEach'; amount: number }
  | { type: 'goToJail' }
  | { type: 'getOutOfJailFree' };

/** Single Chance or Community Chest card definition with localized text and effect. */
export interface CardConfig {
  id: string;
  deck: CardDeckType;
  text: LocalizedText;
  effect: CardEffect;
}

/** Complete 40-tile board definition, economy constants, and card decks for a MapId. */
export interface BoardConfig {
  id: MapId;
  name: LocalizedText;
  subtitle: LocalizedText;
  currencySymbol: string;
  goSalary: number;
  jailFine: number;
  startingCash: number;
  bankHouses: number;
  bankHotels: number;
  tiles: readonly TileConfig[];
  chanceCards: readonly CardConfig[];
  chestCards: readonly CardConfig[];
}

const PlayerStateSchema = z.object({
  id: z.string(),
  name: z.string(),
  isBot: z.boolean(),
  personality: BotPersonalitySchema.optional(),
  token: TokenKindSchema,
  color: z.string(),
  position: z.number().int().min(0).max(39),
  cash: z.number().finite(),
  inJail: z.boolean(),
  jailTurns: z.number().int().min(0).max(3),
  jailFreeCards: z.number().int().min(0),
  bankrupt: z.boolean(),
  turnsTaken: z.number().int().min(0),
});
/** Runtime state of a single player in GameState. */
export type PlayerState = z.infer<typeof PlayerStateSchema>;

const PropertyOwnershipSchema = z.object({
  ownerId: z.string(),
  houses: z.number().int().min(0).max(5),
  mortgaged: z.boolean(),
});
/** Ownership, building count (0-4 houses, 5 = hotel), and mortgage status of a tile. */
export type PropertyOwnership = z.infer<typeof PropertyOwnershipSchema>;

const TurnPhaseSchema = z.enum([
  'PRE_ROLL',
  'AWAITING_BUY_DECISION',
  'AUCTION',
  'DEBT_RESOLUTION',
  'POST_ROLL',
  'GAME_OVER',
]);
/** State-machine phase governing which commands are legal during a turn. */
export type TurnPhase = z.infer<typeof TurnPhaseSchema>;

const AuctionStateSchema = z.object({
  tileIndex: z.number().int().min(0).max(39),
  highestBid: z.number().int().min(0),
  highestBidderId: z.string().nullable(),
  activeBidderIds: z.array(z.string()),
  currentTurnBidderId: z.string(),
  passedIds: z.array(z.string()),
});
/** Active auction bidding state when a player declines to buy an unowned property. */
export type AuctionState = z.infer<typeof AuctionStateSchema>;

const DebtStateSchema = z.object({
  debtorId: z.string(),
  creditorId: z.string(), // player id or 'bank'
  amount: z.number().int().positive(),
  reason: z.string(),
});
/** Pending unpaid debt that must be settled via liquidation or bankruptcy. */
export type DebtState = z.infer<typeof DebtStateSchema>;

/** Zod schema for TRADE_REJECTED reason codes. */
export const TradeRejectReasonSchema = z.enum([
  'low_value',
  'protects_monopoly',
  'manual',
  'not_for_sale',
  'muted_proposer',
]);
/** Reason code attached to TRADE_REJECTED events. */
export type TradeRejectReason = z.infer<typeof TradeRejectReasonSchema>;

/** Zod schema validating a player-to-player TradeOffer payload. */
export const TradeOfferSchema = z.object({
  id: z.string(),
  fromPlayerId: z.string(),
  toPlayerId: z.string(),
  offerCash: z.number().int().min(0),
  requestCash: z.number().int().min(0),
  offerTileIndices: z.array(z.number().int().min(0).max(39)),
  requestTileIndices: z.array(z.number().int().min(0).max(39)),
  offerJailCards: z.number().int().min(0),
  requestJailCards: z.number().int().min(0),
});
/** Bilateral trade offer proposing cash, properties, and Get Out of Jail Free cards. */
export type TradeOffer = z.infer<typeof TradeOfferSchema>;

/** Zod schema for optional Monopoly house-rule toggles. */
export const HouseRulesConfigSchema = z.object({
  fastMode: z.boolean(),
  freeParkingJackpot: z.boolean(),
  doubleGoOnExactLand: z.boolean(),
  maxTurns: z.number().int().positive().nullable(),
});
/** Optional Monopoly house-rule toggles configured at match creation. */
export type HouseRulesConfig = z.infer<typeof HouseRulesConfigSchema>;

/** Default classic Monopoly house-rules configuration (all optional variants off). */
export const DEFAULT_HOUSE_RULES: HouseRulesConfig = {
  fastMode: false,
  freeParkingJackpot: false,
  doubleGoOnExactLand: false,
  maxTurns: null,
};

const MatchStatsSchema = z.object({
  rentCollectedByPlayer: z.record(z.string(), z.number()),
  rentPaidByPlayer: z.record(z.string(), z.number()),
  rentEarnedByTile: z.record(z.string(), z.number()),
  propertiesBoughtByPlayer: z.record(z.string(), z.number()),
});
/** Cumulative rent and acquisition telemetry tracked throughout a match. */
export type MatchStats = z.infer<typeof MatchStatsSchema>;

const TradeRejectionRecordSchema = z.object({
  rejections: z.number().int().min(1),
  lastTurn: z.number().int().min(1),
  lastOfferValue: z.number().int().min(0),
  cooldownUntilTurn: z.number().int().min(1),
});
/** Persistent rejection & backoff record keyed by `${fromId}->${toId}:${tileIndex}`. */
export type TradeRejectionRecord = z.infer<typeof TradeRejectionRecordSchema>;

/** Root Zod schema validating a complete serialized GameState (used for save/load & import). */
export const GameStateSchema = z.object({
  version: z.literal(1),
  seed: z.number().int(),
  rngState: z.number().int().nonnegative(),
  mapId: MapIdSchema,
  turnNumber: z.number().int().min(1),
  activePlayerIndex: z.number().int().min(0),
  phase: TurnPhaseSchema,
  doublesCount: z.number().int().min(0).max(3),
  lastDice: z.tuple([z.number().int().min(1).max(6), z.number().int().min(1).max(6)]).nullable(),
  players: z.array(PlayerStateSchema).min(2).max(6),
  properties: z.record(z.string(), PropertyOwnershipSchema),
  bankHouses: z.number().int().min(0),
  bankHotels: z.number().int().min(0),
  chanceDeck: z.array(z.string()),
  chestDeck: z.array(z.string()),
  auction: AuctionStateSchema.nullable(),
  pendingDebt: DebtStateSchema.nullable(),
  pendingTrade: TradeOfferSchema.nullable(),
  winnerId: z.string().nullable(),
  rentOverride: z
    .object({
      tileIndex: z.number().int().min(0).max(39),
      multiplier: z.number().int().positive(),
      mode: z.enum(['station_double', 'utility_10x']),
    })
    .nullable(),
  houseRules: HouseRulesConfigSchema,
  freeParkingPool: z.number().int().min(0),
  tradeProposedThisTurn: z.boolean(),
  stats: MatchStatsSchema,
  tradeRejectionHistory: z.record(z.string(), TradeRejectionRecordSchema).optional(),
  lastBotTradeOfferTurn: z.record(z.string(), z.number().int().min(0)).optional(),
  tradeBlockedTiles: z.record(z.string(), z.array(z.number().int().min(0).max(39))).optional(),
  mutedTradeProposers: z
    .record(z.string(), z.record(z.string(), z.number().int().min(0)))
    .optional(),
  autoDeclineBotTrades: z.record(z.string(), z.boolean()).optional(),
});

/** Complete deterministic Monopoly match state validated by GameStateSchema. */
export type GameState = z.infer<typeof GameStateSchema>;

/** Initial player seat configuration (name, bot/human, token, color) for match creation. */
export interface PlayerSetupConfig {
  id: string;
  name: string;
  isBot: boolean;
  personality?: BotPersonality;
  token: TokenKind;
  color: string;
}

/** Match initialization parameters passed to createInitialState or LocalGameSession. */
export interface GameSetupConfig {
  mapId: MapId;
  seed: number;
  players: PlayerSetupConfig[];
  houseRules?: Partial<HouseRulesConfig>;
}
