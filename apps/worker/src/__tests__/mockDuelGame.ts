import {
  type BaseGameEvent,
  createSimultaneousCollector,
  type GameDefinition,
  getPendingPlayerIds,
  isSimultaneousComplete,
  type SimultaneousCollector,
  submitSimultaneousAction,
} from '@bil/game-core';

interface DuelConfig {
  targetMoves: number;
}

type DuelCommand =
  | { type: 'SUBMIT_MOVE'; playerId: string; value: number }
  | { type: 'FINISH_NOW'; playerId: string };

type DuelDef = GameDefinition<DuelState, DuelView, DuelCommand, DuelEvent, DuelConfig>;

function createMockSchema<T>(
  validate: (raw: unknown) => { ok: true; data: T } | { ok: false; message: string },
) {
  return {
    safeParse(raw: unknown) {
      const res = validate(raw);
      return res.ok
        ? { success: true as const, data: res.data }
        : { success: false as const, error: new Error(res.message) };
    },
  };
}

function validateDuelConfig(
  raw: unknown,
): { ok: true; data: DuelConfig } | { ok: false; message: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, message: 'Config must be an object.' };
  }
  const value = (raw as { targetMoves?: unknown }).targetMoves;
  if (value === undefined) return { ok: true, data: { targetMoves: 12 } };
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 20) {
    return { ok: false, message: 'targetMoves must be an integer between 1 and 20.' };
  }
  return { ok: true, data: { targetMoves: value } };
}

function validateDuelCommand(
  raw: unknown,
): { ok: true; data: DuelCommand } | { ok: false; message: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, message: 'Command must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.playerId !== 'string' || !obj.playerId) {
    return { ok: false, message: 'playerId is required.' };
  }
  if (obj.type === 'FINISH_NOW') {
    return { ok: true, data: { type: 'FINISH_NOW', playerId: obj.playerId } };
  }
  if (obj.type === 'SUBMIT_MOVE' && typeof obj.value === 'number' && Number.isInteger(obj.value)) {
    return { ok: true, data: { type: 'SUBMIT_MOVE', playerId: obj.playerId, value: obj.value } };
  }
  return { ok: false, message: 'Invalid duel command.' };
}

const DuelConfigSchema = createMockSchema(validateDuelConfig) as unknown as DuelDef['configSchema'];
const DuelCommandSchema = createMockSchema(
  validateDuelCommand,
) as unknown as DuelDef['commandSchema'];

interface DuelEvent extends BaseGameEvent {
  type: 'SECRET_DEALT' | 'MOVE_RECORDED' | 'ROUND_RESOLVED' | 'MATCH_FINISHED';
  targetId?: string;
  playerId?: string;
  value?: number;
  round?: number;
}

/** Internal state for the hidden-info simultaneous-action mock game used in worker tests. */
export interface DuelState {
  round: number;
  moveCount: number;
  targetMoves: number;
  finished: boolean;
  secrets: Record<string, number>;
  collector: SimultaneousCollector<number>;
}

/** Viewer-projected state for the mock duel game exposing only the viewer's own secret. */
export interface DuelView {
  round: number;
  moveCount: number;
  targetMoves: number;
  finished: boolean;
  pendingPlayerIds: string[];
  secrets: Record<string, number>;
}

function projectSecrets(secrets: Record<string, number>, viewerId: string): Record<string, number> {
  if (viewerId === 'spectator' || !(viewerId in secrets)) return {};
  return { [viewerId]: secrets[viewerId]! };
}

function handleSubmitMove(
  state: DuelState,
  playerId: string,
  value: number,
): { ok: true; state: DuelState; events: DuelEvent[] } | { ok: false; error: string } {
  const nextCollector = submitSimultaneousAction(state.collector, playerId, value);
  const moveCount = state.moveCount + 1;
  const events: DuelEvent[] = [{ type: 'MOVE_RECORDED', playerId, value }];
  if (!isSimultaneousComplete(nextCollector)) {
    return { ok: true, state: { ...state, moveCount, collector: nextCollector }, events };
  }
  const nextRound = state.round + 1;
  const finished = moveCount >= state.targetMoves;
  events.push({ type: 'ROUND_RESOLVED', round: state.round });
  if (finished) events.push({ type: 'MATCH_FINISHED' });
  return {
    ok: true,
    state: {
      ...state,
      round: nextRound,
      moveCount,
      finished,
      collector: createSimultaneousCollector<number>(Object.keys(state.secrets)),
    },
    events,
  };
}

/** Create a hidden-info simultaneous-action GameDefinition for testing generic room features. */
export const secretDuelDefinition: GameDefinition<
  DuelState,
  DuelView,
  DuelCommand,
  DuelEvent,
  DuelConfig
> = {
  id: 'secret-duel',
  version: 1,
  genre: 'card',
  capabilities: {
    minPlayers: 2,
    maxPlayers: 2,
    turnMode: 'simultaneous',
    hasHiddenInfo: true,
    supportsBots: true,
    supportsSpectators: true,
  },
  configSchema: DuelConfigSchema,
  commandSchema: DuelCommandSchema,
  defaultConfig: { targetMoves: 12 },
  createInitialState(setup) {
    const ids = setup.players.map((p) => p.id);
    const secrets: Record<string, number> = {};
    const events: DuelEvent[] = [];
    ids.forEach((id, idx) => {
      const secret = (idx + 1) * 100 + (setup.seed % 97);
      secrets[id] = secret;
      events.push({ type: 'SECRET_DEALT', targetId: id, value: secret });
    });
    return {
      state: {
        round: 1,
        moveCount: 0,
        targetMoves: setup.config.targetMoves,
        finished: false,
        secrets,
        collector: createSimultaneousCollector<number>(ids),
      },
      events,
    };
  },
  applyCommand(state, command) {
    if (state.finished) return { ok: false, error: 'Match already finished.' };
    if (command.type === 'FINISH_NOW') {
      return {
        ok: true,
        state: { ...state, finished: true },
        events: [{ type: 'MATCH_FINISHED' }],
      };
    }
    return handleSubmitMove(state, command.playerId, command.value);
  },
  getActingPlayerIds(state) {
    return state.finished ? [] : getPendingPlayerIds(state.collector);
  },
  getLegalCommandTypes(state, playerId) {
    if (state.finished) return [];
    const pending = getPendingPlayerIds(state.collector).includes(playerId);
    return pending ? ['SUBMIT_MOVE', 'FINISH_NOW'] : [];
  },
  isGameOver(state) {
    return state.finished ? { winnerIds: Object.keys(state.secrets), reason: 'DONE' } : null;
  },
  projectStateForPlayer(state, viewerId) {
    return {
      round: state.round,
      moveCount: state.moveCount,
      targetMoves: state.targetMoves,
      finished: state.finished,
      pendingPlayerIds: getPendingPlayerIds(state.collector),
      secrets: projectSecrets(state.secrets, viewerId),
    };
  },
  projectEventsForPlayer(events, viewerId) {
    return events.filter((ev) => ev.type !== 'SECRET_DEALT' || ev.targetId === viewerId);
  },
  chooseBotCommand(state, botId) {
    return state.finished ? null : { type: 'SUBMIT_MOVE', playerId: botId, value: 1 };
  },
  chooseTimeoutCommand(state, playerId) {
    return state.finished ? null : { type: 'SUBMIT_MOVE', playerId, value: 0 };
  },
};
