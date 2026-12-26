import {
  type GameCommand,
  type GameState,
  getBoardConfig,
  getUpcomingRentRisk,
  type Language,
  planUnmortgageAll,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useState } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon, KeycapHint } from '../primitives';
import {
  buildPropertyGroups,
  filterPropertyEntries,
  type PropertyFilter,
  PropertyGroupSectionCard,
} from './_internal/PropertyManagerParts';
import type { CommandDispatch } from './_internal/propertyActions';
import { ModalDialog } from './ModalDialog';

interface PropertyManagerModalProps {
  open: boolean;
  gameState: GameState;
  language: Language;
  playerId: string;
  canUndo?: boolean;
  onUndo?: () => void;
  onFocusTile?: (tileIndex: number) => void;
  onDispatch: CommandDispatch;
  onDispatchBatch?: (cmds: readonly GameCommand[]) => void;
  onClose: () => void;
}

function PropertyManagerHeader({
  bankHouses,
  bankHotels,
  currencySymbol,
  cash,
  maxRentRisk,
  t,
}: {
  bankHouses: number;
  bankHotels: number;
  currencySymbol: string;
  cash: number;
  maxRentRisk: number;
  t: ReturnType<typeof useT>;
}) {
  const isCashAtRisk = maxRentRisk > 0 && cash < maxRentRisk;
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-gradient-to-r from-[#241a13] via-[#2f2218] to-[#241a13] px-3.5 py-2.5 text-xs text-amber-100 shadow-[inset_0_1px_0_rgba(254,243,199,0.12)]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-1.5 font-bold text-amber-300">
          <GameIcon name="bank" className="h-4 w-4" />
          <span>{t.bankSupply}</span>
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <GameIcon name="house" className="h-3.5 w-3.5 text-emerald-400" />
          <strong>{bankHouses}</strong> {t.housesLeft}
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <GameIcon name="hotel" className="h-3.5 w-3.5 text-rose-400" />
          <strong>{bankHotels}</strong> {t.hotelsLeft}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {maxRentRisk > 0 && (
          <span
            data-testid="prop-cash-safety-badge"
            title={`${t.propCashRiskDetail}: ${formatMoney(maxRentRisk, currencySymbol)}`}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
              isCashAtRisk
                ? 'border-rose-400/60 bg-rose-950/70 text-rose-200'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            <span>⚠ {t.propCashSafeWarning}:</span>
            <span>{formatMoney(maxRentRisk, currencySymbol)}</span>
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="text-amber-200/70">{t.propCashLabel}:</span>
          <span
            data-testid="prop-manager-cash"
            className="game-font-display text-sm font-extrabold text-amber-300 tabular-nums"
          >
            {currencySymbol}
            {cash.toLocaleString()}
          </span>
        </span>
      </div>
    </div>
  );
}

/** Real estate deed ledger modal for building, selling, mortgaging, and unmortgaging owned properties. */
export function PropertyManagerModal({
  open,
  gameState,
  language,
  playerId,
  canUndo = false,
  onUndo,
  onFocusTile,
  onDispatch,
  onDispatchBatch,
  onClose,
}: PropertyManagerModalProps) {
  const t = useT(language);
  const [filter, setFilter] = useState<PropertyFilter>('all');
  const board = getBoardConfig(gameState.mapId);
  const cash = gameState.players.find((p) => p.id === playerId)?.cash ?? 0;

  const ownedEntries = Object.entries(gameState.properties)
    .filter(([, own]) => own.ownerId === playerId)
    .sort(([a], [b]) => Number(a) - Number(b));

  const filteredEntries = filterPropertyEntries(ownedEntries, filter, gameState, board, playerId);
  const groups = buildPropertyGroups(filteredEntries, gameState, board, playerId, t);
  const unmortgagePlan = planUnmortgageAll(gameState, board, playerId);
  const rentRisk = getUpcomingRentRisk(gameState, board, playerId);
  const blockedTiles = new Set(gameState.tradeBlockedTiles?.[playerId] ?? []);
  const mutedProposers = Object.entries(gameState.mutedTradeProposers?.[playerId] ?? {}).filter(
    ([, until]) => until > gameState.turnNumber,
  );

  const filterTabs = [
    { id: 'all', label: t.propFilterAll, testId: 'prop-filter-all' },
    { id: 'monopoly', label: t.propFilterMonopoly, testId: 'prop-filter-monopoly' },
    { id: 'mortgaged', label: t.propFilterMortgaged, testId: 'prop-filter-mortgaged' },
  ] as const;

  const runBatch = (cmds: readonly GameCommand[]) => {
    if (onDispatchBatch) {
      onDispatchBatch(cmds);
    } else {
      for (const cmd of cmds) onDispatch(cmd);
    }
  };

  return (
    <ModalDialog open={open} title={t.manageProps} onClose={onClose} maxWidthClass="max-w-2xl">
      <PropertyManagerHeader
        bankHouses={gameState.bankHouses}
        bankHotels={gameState.bankHotels}
        currencySymbol={board.currencySymbol}
        cash={cash}
        maxRentRisk={rentRisk.maxRent}
        t={t}
      />

      {ownedEntries.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => (
              <GameButton
                key={tab.id}
                variant={filter === tab.id ? 'gold' : 'ghost'}
                size="sm"
                data-testid={tab.testId}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </GameButton>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {unmortgagePlan.count > 0 && (
              <GameButton
                variant="sky"
                size="sm"
                data-testid="prop-unmortgage-all-btn"
                onClick={() => runBatch(unmortgagePlan.commands)}
                className="tabular-nums"
              >
                {t.propUnmortgageAll} (−
                {formatMoney(unmortgagePlan.totalAmount, board.currencySymbol)})
              </GameButton>
            )}
            {canUndo && onUndo && (
              <GameButton variant="ghost" size="sm" data-testid="prop-undo-btn" onClick={onUndo}>
                <span>{t.undoAction}</span>
                <KeycapHint label="Ctrl+Z" />
              </GameButton>
            )}
          </div>
        </div>
      )}

      {mutedProposers.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-400/20 bg-[#1a130e] px-3 py-2 text-xs">
          <span className="text-amber-200/75">{t.tradeMutedBotsLabel}:</span>
          {mutedProposers.map(([botId]) => {
            const botName = gameState.players.find((p) => p.id === botId)?.name ?? botId;
            return (
              <GameButton
                key={botId}
                variant="ghost"
                size="sm"
                onClick={() =>
                  onDispatch({
                    type: 'UPDATE_TRADE_PREFERENCES',
                    playerId,
                    muteProposerId: botId,
                    muteUntilTurn: null,
                  })
                }
              >
                {botName} · {t.tradeUnmuteBot} ×
              </GameButton>
            );
          })}
        </div>
      )}

      {ownedEntries.length === 0 ? (
        <p className="py-8 text-center text-sm text-amber-200/60">{t.unowned}</p>
      ) : filteredEntries.length === 0 ? (
        <p className="py-8 text-center text-sm text-amber-200/60">{t.propEmptyFilter}</p>
      ) : (
        <div className="space-y-3">
          {groups.map((grp) => (
            <PropertyGroupSectionCard
              key={grp.key}
              grp={grp}
              gameState={gameState}
              board={board}
              playerId={playerId}
              language={language}
              blockedTiles={blockedTiles}
              onFocusTile={
                onFocusTile
                  ? (idx) => {
                      onClose();
                      onFocusTile(idx);
                    }
                  : undefined
              }
              onDispatch={onDispatch}
              onRunBatch={runBatch}
            />
          ))}
        </div>
      )}
    </ModalDialog>
  );
}
