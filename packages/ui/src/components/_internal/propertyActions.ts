import {
  type BoardConfig,
  canBuildHouse,
  canMortgage,
  canSellHouse,
  canUnmortgage,
  type GameCommand,
  type GameState,
  getMortgageValue,
  getUnmortgageCost,
  type Language,
  type PropertyOwnership,
  type TileConfig,
} from '@bil/engine';
import { translateRuleReason } from '../../i18n/translations';

export type CommandDispatch = (cmd: GameCommand) => { ok: boolean; error?: string } | undefined;

export interface PropertyActionChecks {
  buildCheck: { ok: boolean; reason?: string };
  sellCheck: { ok: boolean; reason?: string };
  mortCheck: { ok: boolean; reason?: string };
  unmortCheck: { ok: boolean; reason?: string };
  mortgageVal: number;
  unmortgageCost: number;
}

export function evaluatePropertyActions(
  gameState: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): PropertyActionChecks {
  return {
    buildCheck: canBuildHouse(gameState, board, playerId, tileIndex),
    sellCheck: canSellHouse(gameState, board, playerId, tileIndex),
    mortCheck: canMortgage(gameState, board, playerId, tileIndex),
    unmortCheck: canUnmortgage(gameState, board, playerId, tileIndex),
    mortgageVal: getMortgageValue(board, tileIndex),
    unmortgageCost: getUnmortgageCost(board, tileIndex),
  };
}

export function getOwnerActionHint(
  own: PropertyOwnership | undefined,
  tile: TileConfig,
  checks: PropertyActionChecks,
  language: Language,
  checkMortgageWhenHouses = false,
): string {
  if (own?.mortgaged) {
    return checks.unmortCheck.ok ? '' : translateRuleReason(checks.unmortCheck.reason, language);
  }
  const houses = own?.houses ?? 0;
  if (tile.kind === 'street' && houses < 5 && !checks.buildCheck.ok) {
    return translateRuleReason(checks.buildCheck.reason, language);
  }
  if (checkMortgageWhenHouses && !checks.mortCheck.ok && houses > 0) {
    return translateRuleReason(checks.mortCheck.reason, language);
  }
  return '';
}
