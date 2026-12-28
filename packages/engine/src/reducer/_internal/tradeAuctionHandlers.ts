import type { GameCommand } from '../../commands';
import type { DomainEvent } from '../../events';
import { applyPassAuction, applyPlaceBid } from '../../rules/auction';
import { applyBankruptcy, applyConcede, applyDebtSettlement } from '../../rules/bankruptcy';
import {
  applyAcceptTrade,
  applyCancelTrade,
  applyProposeTrade,
  applyRejectTrade,
  applyUpdateTradePreferences,
} from '../../rules/trade';
import type { BoardConfig, GameState, PlayerState } from '../../types';

/** Discriminated result returned by applyCommand and command handlers, containing next state and events on success. */
export type ApplyCommandResult =
  { ok: true; state: GameState; events: DomainEvent[] } | { ok: false; error: string };

/** Dispatches commands allowed while a trade proposal is pending resolution. */
export function handlePendingTradeCommand(
  state: GameState,
  board: BoardConfig,
  cmd: GameCommand,
): ApplyCommandResult {
  if (cmd.type === 'ACCEPT_TRADE') return applyAcceptTrade(state, board, cmd.playerId);
  if (cmd.type === 'REJECT_TRADE') {
    return applyRejectTrade(state, board, cmd.playerId, {
      reason: cmd.reason,
      lockRequestedTiles: cmd.lockRequestedTiles,
      muteProposerTurns: cmd.muteProposerTurns,
    });
  }
  if (cmd.type === 'CANCEL_TRADE') return applyCancelTrade(state, cmd.playerId);
  if (cmd.type === 'UPDATE_TRADE_PREFERENCES') return applyUpdateTradePreferences(state, cmd);
  return { ok: false, error: 'Resolve pending trade first' };
}

/** Handles auction, debt, bankruptcy, concession, and trade commands callable outside active-player turn gating. */
export function handleNonActiveCommand(
  state: GameState,
  board: BoardConfig,
  active: PlayerState,
  cmd: GameCommand,
): ApplyCommandResult | null {
  switch (cmd.type) {
    case 'PLACE_BID':
      return applyPlaceBid(state, cmd.playerId, cmd.amount);
    case 'PASS_AUCTION':
      return applyPassAuction(state, cmd.playerId);
    case 'SETTLE_DEBT':
      return applyDebtSettlement(state, cmd.playerId);
    case 'DECLARE_BANKRUPTCY':
      return applyBankruptcy(state, board, cmd.playerId);
    case 'CONCEDE':
      return applyConcede(state, board, cmd.playerId);
    case 'UPDATE_TRADE_PREFERENCES':
      return applyUpdateTradePreferences(state, cmd);
    case 'PROPOSE_TRADE': {
      const isDebtorSelling =
        state.phase === 'DEBT_RESOLUTION' && state.pendingDebt?.debtorId === cmd.playerId;
      if (cmd.playerId !== active.id && !isDebtorSelling) {
        return { ok: false, error: 'Only active player can propose trade' };
      }
      return applyProposeTrade(state, board, cmd.offer);
    }
    case 'ACCEPT_TRADE':
    case 'REJECT_TRADE':
    case 'CANCEL_TRADE':
      return { ok: false, error: 'No pending trade' };
    default:
      return null;
  }
}
