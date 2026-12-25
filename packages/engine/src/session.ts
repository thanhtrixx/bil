import type { GameCommand } from './commands';
import type { DomainEvent } from './events';
import { type ApplyCommandResult, applyCommand, createInitialState } from './reducer/applyCommand';
import type { GameSetupConfig, GameState } from './types';

/** Transport-agnostic game session contract enabling local or future network play. */
export interface GameTransport {
  getState(): GameState;
  dispatch(command: GameCommand): ApplyCommandResult;
  subscribe(listener: (state: GameState, events: DomainEvent[]) => void): () => void;
}

/** In-memory GameTransport implementation keeping deterministic state and command log. */
export class LocalGameSession implements GameTransport {
  private state: GameState;
  private initialEvents: DomainEvent[] = [];
  private commandLog: GameCommand[] = [];
  private listeners = new Set<(state: GameState, events: DomainEvent[]) => void>();

  constructor(configOrState: GameSetupConfig | GameState) {
    if ('version' in configOrState) {
      this.state = configOrState;
    } else {
      const init = createInitialState(configOrState);
      this.state = init.state;
      this.initialEvents = init.events;
    }
  }

  /** Return the initial domain events produced when constructed from GameSetupConfig. */
  getInitialEvents(): readonly DomainEvent[] {
    return this.initialEvents;
  }

  getState(): GameState {
    return this.state;
  }

  getCommandLog(): readonly GameCommand[] {
    return this.commandLog;
  }

  dispatch(command: GameCommand): ApplyCommandResult {
    const res = applyCommand(this.state, command);
    if (!res.ok) return res;
    this.state = res.state;
    this.commandLog.push(command);
    for (const listener of this.listeners) {
      listener(this.state, res.events);
    }
    return res;
  }

  loadState(nextState: GameState): void {
    this.state = nextState;
    this.commandLog = [];
    for (const listener of this.listeners) {
      listener(this.state, []);
    }
  }

  subscribe(listener: (state: GameState, events: DomainEvent[]) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
