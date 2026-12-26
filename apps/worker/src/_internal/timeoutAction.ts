import { chooseBotCommand, type GameCommand, type GameState } from '@bil/engine';

/** Choose a safe fallback GameCommand when a human player's turn timer expires. */
export function chooseTimeoutCommand(state: GameState, playerId: string): GameCommand | null {
  if (state.pendingTrade && state.pendingTrade.toPlayerId === playerId) {
    return { type: 'REJECT_TRADE', playerId, reason: 'manual' };
  }

  switch (state.phase) {
    case 'PRE_ROLL':
      return { type: 'ROLL_DICE', playerId };
    case 'AWAITING_BUY_DECISION':
      return { type: 'DECLINE_PROPERTY', playerId };
    case 'AUCTION':
      return { type: 'PASS_AUCTION', playerId };
    case 'DEBT_RESOLUTION':
      return chooseBotCommand(state, playerId);
    case 'POST_ROLL':
      return { type: 'END_TURN', playerId };
    case 'GAME_OVER':
      return null;
  }
}
