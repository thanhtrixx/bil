// --- Domain Types, Constants & Validation Schemas ---
export { BOT_PERSONALITIES, MAP_IDS, PLAYER_COLORS, TOKEN_KINDS } from '@bil/shared';

// --- Bot, Session Transport & Invariants ---
export {
  chooseBotCommand,
  evaluateBotTradeDecision,
  isBotOnlyAuction,
  resolveBotOnlyAuction,
} from './bot/botAgent';

// --- Commands & Domain Events ---
export { type GameCommand, GameCommandSchema, type GameCommandType } from './commands';
export { type DomainEvent, DomainEventSchema } from './events';
export { assertGameInvariants } from './invariants';
// --- Boards & Maps ---
export { getBoardConfig, MAPS } from './maps';
export {
  type ClientWsMessage,
  ClientWsMessageSchema,
  type CreateRoomBody,
  CreateRoomBodySchema,
  OnlineEmoteIdSchema,
  ROOM_CODE_ALPHABET,
  RoomCodeSchema,
  type RoomPreview,
  RoomPreviewSchema,
  type RoomSeat,
  RoomSeatSchema,
  type RoomSnapshot,
  RoomSnapshotSchema,
  redactStateForClient,
  type ServerWsMessage,
  ServerWsMessageSchema,
} from './multiplayer';
// --- Reducer & Legal Action Queries ---
export {
  type ApplyCommandResult,
  applyCommand,
  createInitialState,
  getBuildableTiles,
  getLegalCommandTypes,
  getMortgageableTiles,
  getSellableTiles,
  getUnmortgageableTiles,
} from './reducer/applyCommand';
export {
  canBuildHouse,
  canMortgage,
  canSellHouse,
  canUnmortgage,
  getMortgageValue,
  getUnmortgageCost,
  type ValidationResult,
} from './rules/building';
export {
  type BulkActionPlan,
  planBuildGroupRound,
  planSellGroupRound,
  planUnmortgageAll,
} from './rules/bulkActions';
export {
  analyzeDebtLiquidation,
  type DebtLiquidationAnalysis,
  type LiquidationStep,
} from './rules/debtPlanner';
export {
  type DiceRangeTileHint,
  getDiceRangePreview,
  getUpcomingRentRisk,
  type UpcomingRentRisk,
} from './rules/dicePreview';
// --- Pure Domain Queries & Validators ---
export {
  calculateNetWorth,
  getActingPlayerId,
  getGroupTiles,
  getOwnership,
  getPlayer,
  getTile,
  groupHasAnyHouses,
  hasMonopoly,
  isBuyableTile,
} from './rules/helpers';
export { movePlayerBySteps, movePlayerToTile, resolveTileLanding } from './rules/movement';
export { calculateRent } from './rules/rent';
export {
  evaluateTradeFairness,
  type TradeFairnessEvaluation,
  validateTradeOffer,
} from './rules/trade';
export { type GameTransport, LocalGameSession } from './session';
export {
  type AuctionState,
  type BoardConfig,
  type BotPersonality,
  type BuyableTileConfig,
  type CardConfig,
  type CardDeckType,
  COLOR_GROUP_HEX,
  COLOR_GROUPS,
  type ColorGroup,
  DEFAULT_HOUSE_RULES,
  type DebtState,
  type GameSetupConfig,
  type GameState,
  GameStateSchema,
  type HouseRulesConfig,
  type Language,
  type LocalizedText,
  type MapId,
  type MatchStats,
  type PlayerSetupConfig,
  type PlayerState,
  type PropertyOwnership,
  type StreetTileConfig,
  type TileConfig,
  type TokenKind,
  type TradeOffer,
  TradeOfferSchema,
  type TradeRejectionRecord,
  type TradeRejectReason,
  type TurnPhase,
} from './types';
