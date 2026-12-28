import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { verifyGameDefinition } from '../compliance';
import { normalizeSeed, shuffleArray } from '../rng';
import {
  advanceTurnRing,
  createTurnRing,
  getCurrentTurnPlayer,
  type TurnRingState,
} from '../turnKit';
import type { GameDefinition } from '../types';

interface MiniCardState {
  rngState: number;
  deck: string[];
  hands: Record<string, string[]>;
  turnRing: TurnRingState;
  winnerId: string | null;
}

interface MiniCardView {
  deckCount: number;
  handCounts: Record<string, number>;
  myHand: string[];
  actingPlayerId: string | null;
  winnerId: string | null;
}

const MiniConfigSchema = z.object({ handSize: z.number().int().min(1).max(5) });
const MiniCommandSchema = z.object({
  type: z.literal('PLAY_TOP'),
  playerId: z.string(),
});

type MiniConfig = z.infer<typeof MiniConfigSchema>;
type MiniCommand = z.infer<typeof MiniCommandSchema>;
type MiniEvent = { type: 'CARD_PLAYED'; playerId: string; card: string; secretNote?: string };

function projectViewerHand(
  hands: Record<string, string[]>,
  viewerId: string,
  leakSecret: boolean,
): string[] {
  if (leakSecret) return Object.values(hands).flat();
  if (viewerId === 'spectator') return [];
  return [...(hands[viewerId] ?? [])];
}

function findLeakedOpponentCard(
  state: MiniCardState,
  viewerId: string,
  projected: MiniCardView,
): string | null {
  const serialized = JSON.stringify(projected);
  const opponentEntries = Object.entries(state.hands).filter(([ownerId]) => ownerId !== viewerId);
  for (const [ownerId, cards] of opponentEntries) {
    const leaked = cards.find((card) => serialized.includes(card));
    if (leaked) return `Leaked ${ownerId}'s card ${leaked}`;
  }
  return null;
}

function createHiddenInfoFixture(
  leakSecret = false,
): GameDefinition<MiniCardState, MiniCardView, MiniCommand, MiniEvent, MiniConfig> {
  return {
    id: 'mini-card',
    version: 1,
    genre: 'card',
    capabilities: {
      minPlayers: 2,
      maxPlayers: 4,
      turnMode: 'sequential',
      hasHiddenInfo: true,
      supportsBots: true,
      supportsSpectators: true,
    },
    configSchema: MiniConfigSchema,
    commandSchema: MiniCommandSchema,
    defaultConfig: { handSize: 3 },
    createInitialState({ seed, players, config }) {
      const allCards = Array.from(
        { length: players.length * config.handSize + 4 },
        (_, i) => `SECRET_CARD_${String(i).padStart(3, '0')}`,
      );
      const shuffled = shuffleArray(allCards, normalizeSeed(seed));
      const deck = [...shuffled.items];
      const hands: Record<string, string[]> = {};
      for (const p of players) {
        hands[p.id] = deck.splice(0, config.handSize);
      }
      return {
        state: {
          rngState: shuffled.nextState,
          deck,
          hands,
          turnRing: createTurnRing(players.map((p) => p.id)),
          winnerId: null,
        },
        events: [],
      };
    },
    applyCommand(state, command) {
      const current = getCurrentTurnPlayer(state.turnRing);
      if (state.winnerId || current !== command.playerId) {
        return { ok: false, error: 'Not your turn' };
      }
      const hand = [...(state.hands[command.playerId] ?? [])];
      const played = hand.shift();
      if (!played) return { ok: false, error: 'Empty hand' };
      const nextHands = { ...state.hands, [command.playerId]: hand };
      const winnerId = hand.length === 0 ? command.playerId : null;
      return {
        ok: true,
        state: {
          ...state,
          hands: nextHands,
          turnRing: advanceTurnRing(state.turnRing),
          winnerId,
        },
        events: [{ type: 'CARD_PLAYED', playerId: command.playerId, card: played }],
      };
    },
    getActingPlayerIds(state) {
      if (state.winnerId) return [];
      const cur = getCurrentTurnPlayer(state.turnRing);
      return cur ? [cur] : [];
    },
    getLegalCommandTypes(state, playerId) {
      return this.getActingPlayerIds(state).includes(playerId) ? ['PLAY_TOP'] : [];
    },
    isGameOver(state) {
      return state.winnerId ? { winnerIds: [state.winnerId], reason: 'EMPTY_HAND' } : null;
    },
    projectStateForPlayer(state, viewerId) {
      const handCounts = Object.fromEntries(
        Object.entries(state.hands).map(([id, cards]) => [id, cards.length]),
      );
      return {
        deckCount: state.deck.length,
        handCounts,
        myHand: projectViewerHand(state.hands, viewerId, leakSecret),
        actingPlayerId: getCurrentTurnPlayer(state.turnRing),
        winnerId: state.winnerId,
      };
    },
    projectEventsForPlayer(events) {
      return events;
    },
    chooseBotCommand(state, botId) {
      return this.getActingPlayerIds(state).includes(botId)
        ? { type: 'PLAY_TOP', playerId: botId }
        : null;
    },
  };
}

describe('@bil/game-core verifyGameDefinition compliance suite', () => {
  it('passes all compliance checks on a valid hidden-info game plugin', () => {
    const def = createHiddenInfoFixture(false);
    const report = verifyGameDefinition(def, {
      playerCount: 3,
      fuzzMatches: 12,
      checkSecretLeak: findLeakedOpponentCard,
    });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.matchesFuzzed).toBe(12);
    expect(report.totalCommandsApplied).toBeGreaterThan(30);
  });

  it('catches secret leaks when projectStateForPlayer exposes opponent cards', () => {
    const leaky = createHiddenInfoFixture(true);
    const report = verifyGameDefinition(leaky, {
      playerCount: 2,
      fuzzMatches: 1,
      checkSecretLeak: findLeakedOpponentCard,
    });
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.includes('[secret-leak]'))).toBe(true);
  });

  it('catches non-deterministic engines during replay check', () => {
    let counter = 0;
    const base = createHiddenInfoFixture(false);
    const nonDeterministic: typeof base = {
      ...base,
      applyCommand(state, command, ctx) {
        counter += 1;
        const res = base.applyCommand(state, command, ctx);
        if (!res.ok) return res;
        return { ...res, state: { ...res.state, rngState: res.state.rngState + counter } };
      },
    };
    const report = verifyGameDefinition(nonDeterministic, { playerCount: 2, fuzzMatches: 1 });
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.includes('[determinism]'))).toBe(true);
  });

  it('catches invalid static metadata early', () => {
    const bad = { ...createHiddenInfoFixture(false), id: 'Invalid_ID' };
    const report = verifyGameDefinition(bad);
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.includes('[metadata]'))).toBe(true);
  });
});
