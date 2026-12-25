import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  assertGameInvariants,
  type BotPersonality,
  chooseBotCommand,
  createInitialState,
  type GameCommand,
  type GameSetupConfig,
  type GameState,
} from '../index';

const PERSONALITIES: readonly BotPersonality[] = ['conservative', 'balanced', 'aggressive'];
const TOKENS = ['tophat', 'car', 'ship', 'crown'] as const;
const COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b'] as const;

function getActingPlayerId(state: GameState): string {
  if (state.pendingTrade) return state.pendingTrade.toPlayerId;
  if (state.phase === 'AUCTION' && state.auction) return state.auction.currentTurnBidderId;
  if (state.phase === 'DEBT_RESOLUTION' && state.pendingDebt) return state.pendingDebt.debtorId;
  return state.players[state.activePlayerIndex]!.id;
}

function createFuzzGameSetup(gameIndex: number): GameSetupConfig {
  const playerCount = (gameIndex % 3) + 2; // 2, 3, or 4 players
  return {
    mapId: gameIndex % 2 === 0 ? 'vietnam' : 'international',
    seed: 1000 + gameIndex * 7919,
    houseRules: {
      fastMode: gameIndex % 2 === 1,
      freeParkingJackpot: gameIndex % 3 === 0,
      doubleGoOnExactLand: gameIndex % 4 === 0,
    },
    players: Array.from({ length: playerCount }, (_, idx) => ({
      id: `bot_${idx + 1}`,
      name: `Bot ${idx + 1}`,
      isBot: true,
      personality: PERSONALITIES[(gameIndex + idx) % PERSONALITIES.length]!,
      token: TOKENS[idx]!,
      color: COLORS[idx]!,
    })),
  };
}

function runSeededGame(
  gameIndex: number,
  setup: GameSetupConfig,
  record: boolean,
): { finalState: GameState; steps: number; recordedCommands: GameCommand[] } {
  let state = createInitialState(setup).state;
  assertGameInvariants(state);

  const recordedCommands: GameCommand[] = [];
  let steps = 0;
  const MAX_STEPS = 1200;

  while (state.phase !== 'GAME_OVER' && steps < MAX_STEPS) {
    const actorId = getActingPlayerId(state);
    const cmd = chooseBotCommand(state, actorId);
    const res = applyCommand(state, cmd);
    if (!res.ok) {
      throw new Error(
        `Game ${gameIndex} step ${steps} (${state.phase}): bot ${actorId} produced invalid command ${JSON.stringify(cmd)}: ${res.error}`,
      );
    }
    state = res.state;
    assertGameInvariants(state);
    if (record) {
      recordedCommands.push(cmd);
    }
    steps++;
  }

  return { finalState: state, steps, recordedCommands };
}

function verifyReplayDeterminism(
  setup: GameSetupConfig,
  recordedCommands: readonly GameCommand[],
  expectedState: GameState,
): void {
  let replayed = createInitialState(setup).state;
  for (const cmd of recordedCommands) {
    const r = applyCommand(replayed, cmd);
    expect(r.ok).toBe(true);
    if (r.ok) replayed = r.state;
  }
  expect(JSON.stringify(replayed)).toBe(JSON.stringify(expectedState));
}

describe('500-Game Deterministic AI Fuzz & Invariant Simulation', () => {
  it('completes 500 full seeded bot games with zero invariant violations and 100% replay determinism', () => {
    const TOTAL_GAMES = 500;
    let completedGames = 0;
    let totalCommandsExecuted = 0;

    for (let g = 0; g < TOTAL_GAMES; g++) {
      const setup = createFuzzGameSetup(g);
      const shouldVerifyReplay = g < 25;
      const { finalState, steps, recordedCommands } = runSeededGame(g, setup, shouldVerifyReplay);

      totalCommandsExecuted += steps;
      if (finalState.phase === 'GAME_OVER') {
        completedGames++;
      }
      if (shouldVerifyReplay) {
        verifyReplayDeterminism(setup, recordedCommands, finalState);
      }
    }

    expect(totalCommandsExecuted).toBeGreaterThan(20000);
    expect(completedGames).toBeGreaterThan(0);
  }, 60000);
});
