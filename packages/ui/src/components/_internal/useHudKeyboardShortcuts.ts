import type { GameCommand } from '@bil/engine';
import { useEffect } from 'react';
import type { CommandDispatch } from './propertyActions';

export type ToggleableModalKind = 'props' | 'log' | 'rules' | null;

interface HudKeyboardShortcutsOptions {
  activeToggleModal: ToggleableModalKind;
  isBlockingModalOpen: boolean;
  canHumanAct: boolean;
  canManageProps: boolean;
  canUndo: boolean;
  selectedTileIndex: number | null;
  playerIds: readonly string[];
  legal: ReadonlySet<GameCommand['type']>;
  actingPlayerId: string;
  onDispatch: CommandDispatch;
  onToggleLog: () => void;
  onToggleRules: () => void;
  onToggleProps: () => void;
  onOpenTrade: () => void;
  onSelectPlayer: (playerId: string) => void;
  onClearSelectedTile: () => void;
  onCycleCamera: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onQuickSave?: () => void;
  onUndo?: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

/** Attach a window keydown listener that ignores events originating from editable form inputs. */
export function useNonEditableKeyDown(enabled: boolean, handler: (e: KeyboardEvent) => void): void {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      handler(e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, handler]);
}

function dispatchPrimarySpaceOrEnter(
  e: KeyboardEvent,
  legal: ReadonlySet<GameCommand['type']>,
  playerId: string,
  onDispatch: CommandDispatch,
): void {
  if (legal.has('ROLL_DICE')) {
    e.preventDefault();
    onDispatch({ type: 'ROLL_DICE', playerId });
  } else if (legal.has('END_TURN')) {
    e.preventDefault();
    onDispatch({ type: 'END_TURN', playerId });
  } else if (legal.has('SETTLE_DEBT')) {
    e.preventDefault();
    onDispatch({ type: 'SETTLE_DEBT', playerId });
  }
}

function dispatchJailShortcut(
  legal: ReadonlySet<GameCommand['type']>,
  playerId: string,
  onDispatch: CommandDispatch,
): void {
  if (legal.has('USE_JAIL_CARD')) {
    onDispatch({ type: 'USE_JAIL_CARD', playerId });
  } else if (legal.has('PAY_JAIL_FINE')) {
    onDispatch({ type: 'PAY_JAIL_FINE', playerId });
  }
}

function handleHumanTurnKey(e: KeyboardEvent, opts: HudKeyboardShortcutsOptions): boolean {
  if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
    dispatchPrimarySpaceOrEnter(e, opts.legal, opts.actingPlayerId, opts.onDispatch);
    return true;
  }
  const lower = e.key.toLowerCase();
  if (lower === 'b' && opts.legal.has('BUY_PROPERTY')) {
    opts.onDispatch({ type: 'BUY_PROPERTY', playerId: opts.actingPlayerId });
    return true;
  }
  if (lower === 'a' && opts.legal.has('DECLINE_PROPERTY')) {
    opts.onDispatch({ type: 'DECLINE_PROPERTY', playerId: opts.actingPlayerId });
    return true;
  }
  if (lower === 'j') {
    dispatchJailShortcut(opts.legal, opts.actingPlayerId, opts.onDispatch);
    return true;
  }
  if (lower === 't' && opts.legal.has('PROPOSE_TRADE')) {
    opts.onOpenTrade();
    return true;
  }
  return false;
}

function handleModalToggleKey(e: KeyboardEvent, opts: HudKeyboardShortcutsOptions): boolean {
  const lower = e.key.toLowerCase();
  const active = opts.activeToggleModal;
  if (lower === 'p' && (active === 'props' || (active === null && opts.canManageProps))) {
    opts.onToggleProps();
    return true;
  }
  if (lower === 'l' && (active === 'log' || active === null)) {
    opts.onToggleLog();
    return true;
  }
  if (e.key === '?' && (active === 'rules' || active === null)) {
    opts.onToggleRules();
    return true;
  }
  return false;
}

function handleUtilityKey(e: KeyboardEvent, opts: HudKeyboardShortcutsOptions): boolean {
  const lower = e.key.toLowerCase();
  if (lower === 'c') {
    opts.onCycleCamera();
    return true;
  }
  if (lower === 'v') {
    opts.onCycleSpeed();
    return true;
  }
  if (lower === 'm') {
    opts.onToggleMute();
    return true;
  }
  if (e.key >= '1' && e.key <= '6') {
    const pid = opts.playerIds[Number(e.key) - 1];
    if (pid) opts.onSelectPlayer(pid);
    return true;
  }
  return false;
}

function handleModifierShortcut(e: KeyboardEvent, opts: HudKeyboardShortcutsOptions): boolean {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey) return false;
  const lower = e.key.toLowerCase();
  if (lower === 's') {
    e.preventDefault();
    opts.onQuickSave?.();
    return true;
  }
  if (lower === 'z' && opts.canUndo) {
    e.preventDefault();
    opts.onUndo?.();
    return true;
  }
  return false;
}

function processHudKeyDown(e: KeyboardEvent, opts: HudKeyboardShortcutsOptions): void {
  if (handleModifierShortcut(e, opts)) return;
  if (e.metaKey || e.ctrlKey || e.altKey || opts.isBlockingModalOpen) return;
  if (handleModalToggleKey(e, opts) || opts.activeToggleModal !== null) return;

  if (e.key === 'Escape' && opts.selectedTileIndex !== null) {
    opts.onClearSelectedTile();
    return;
  }
  if (handleUtilityKey(e, opts) || !opts.canHumanAct) return;
  handleHumanTurnKey(e, opts);
}

export function useHudKeyboardShortcuts(opts: HudKeyboardShortcutsOptions): void {
  useNonEditableKeyDown(true, (e) => processHudKeyDown(e, opts));
}
