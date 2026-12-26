import {
  analyzeDebtLiquidation,
  type BoardConfig,
  canMortgage,
  canSellHouse,
  type GameCommand,
  type GameState,
  getMortgageValue,
  type Language,
  type LiquidationStep,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { type UI_COPY, useT } from '../i18n/translations';
import { ColorGroupDot, GameButton, GameIcon } from '../primitives';
import type { CommandDispatch } from './_internal/propertyActions';
import { ModalDialog } from './ModalDialog';

/** Props for DebtAssistantModal guiding a debtor through liquidation, rescue trade, or bankruptcy. */
export interface DebtAssistantModalProps {
  open: boolean;
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  debtorId: string;
  canUndo: boolean;
  canProposeTrade: boolean;
  onDispatch: CommandDispatch;
  onDispatchBatch: (cmds: readonly GameCommand[]) => void;
  onUndo?: () => void;
  onOpenRescueTrade: () => void;
  onRequestBankruptcy: () => void;
  onClose: () => void;
}

function DebtSummaryHeader({
  creditorLabel,
  debtAmount,
  currentCash,
  shortfall,
  maxLiquidity,
  currencySymbol,
  t,
}: {
  creditorLabel: string;
  debtAmount: number;
  currentCash: number;
  shortfall: number;
  maxLiquidity: number;
  currencySymbol: string;
  t: (typeof UI_COPY)[Language];
}) {
  const pct = debtAmount > 0 ? Math.min(100, Math.round((currentCash / debtAmount) * 100)) : 100;
  return (
    <div className="game-panel-inset rounded-xl border border-amber-400/25 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-amber-200/80">
          {t.debtCreditor}: <strong className="text-amber-50">{creditorLabel}</strong>
        </span>
        <span className="text-amber-200/80 tabular-nums">
          {t.debtMaxLiquidity}:{' '}
          <strong className="text-amber-300">
            {formatMoney(currentCash + maxLiquidity, currencySymbol)}
          </strong>
        </span>
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="game-font-display text-lg font-extrabold text-amber-100 tabular-nums">
          {formatMoney(currentCash, currencySymbol)} / {formatMoney(debtAmount, currencySymbol)}
        </span>
        {shortfall > 0 ? (
          <span
            data-testid="debt-shortfall-badge"
            className="rounded-full border border-rose-400/50 bg-rose-950/75 px-2.5 py-0.5 font-bold text-rose-200 tabular-nums"
          >
            {t.debtShortfall}: {formatMoney(shortfall, currencySymbol)}
          </span>
        ) : (
          <span
            data-testid="debt-ready-badge"
            className="rounded-full border border-emerald-400/50 bg-emerald-950/75 px-2.5 py-0.5 font-bold text-emerald-200"
          >
            {t.debtReadyToSettle}
          </span>
        )}
      </div>

      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-amber-400/25 bg-[#120d0a]">
        <div
          className={`h-full transition-all ${shortfall === 0 ? 'bg-emerald-400' : 'bg-amber-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function RecommendedPlanCard({
  steps,
  totalProceeds,
  cashAfterPlan,
  board,
  language,
  debtorId,
  onExecute,
}: {
  steps: readonly LiquidationStep[];
  totalProceeds: number;
  cashAfterPlan: number;
  board: BoardConfig;
  language: Language;
  debtorId: string;
  onExecute: (cmds: readonly GameCommand[]) => void;
}) {
  const t = useT(language);
  const executePlan = () => {
    const cmds: GameCommand[] = [
      ...steps.map((s) => s.command),
      { type: 'SETTLE_DEBT', playerId: debtorId },
    ];
    onExecute(cmds);
  };

  const seenCounts = new Map<string, number>();
  const keyedSteps = steps.map((step) => {
    const base = `${step.tileIndex}-${step.kind}`;
    const count = (seenCounts.get(base) ?? 0) + 1;
    seenCounts.set(base, count);
    return { step, key: `${base}-${count}` };
  });

  return (
    <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="game-font-display flex items-center gap-1.5 text-sm font-bold text-emerald-200">
          <GameIcon name="sparkle" className="h-4 w-4 text-emerald-300" />
          <span>{t.debtRecommendedPlan}</span>
        </span>
        <span className="font-bold text-emerald-300 tabular-nums">
          +{formatMoney(totalProceeds, board.currencySymbol)}
        </span>
      </div>

      <div className="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
        {keyedSteps.map(({ step, key }) => {
          const tile = board.tiles[step.tileIndex];
          if (!tile) return null;
          return (
            <div
              key={key}
              className="game-panel-inset flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5"
            >
              <span className="flex min-w-0 items-center gap-2">
                <ColorGroupDot tile={tile} />
                <span className="truncate font-semibold text-amber-50">{tile.name[language]}</span>
                <span className="text-[11px] text-amber-200/70">
                  ({step.kind === 'sell_house' ? t.sellHouse : t.mortgage})
                </span>
              </span>
              <span className="shrink-0 font-bold text-emerald-300 tabular-nums">
                +{formatMoney(step.proceeds, board.currencySymbol)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-400/20 pt-2.5">
        <span className="text-amber-100/80 tabular-nums">
          {t.debtAfterPlanCash}:{' '}
          <strong className="text-emerald-200">
            {formatMoney(cashAfterPlan, board.currencySymbol)}
          </strong>
        </span>
        <GameButton
          variant="emerald"
          size="sm"
          data-testid="debt-execute-plan-btn"
          onClick={executePlan}
        >
          <GameIcon name="check" className="h-3.5 w-3.5" />
          <span>{t.debtExecuteAndSettle}</span>
        </GameButton>
      </div>
    </div>
  );
}

function QuickLiquidateList({
  gameState,
  board,
  language,
  debtorId,
  onDispatch,
}: {
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  debtorId: string;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  const ownedIndices = Object.entries(gameState.properties)
    .filter(([, own]) => own.ownerId === debtorId)
    .map(([idx]) => Number(idx));

  const actionRows = ownedIndices
    .map((tileIndex) => {
      const tile = board.tiles[tileIndex];
      if (!tile) return null;
      const canSell =
        tile.kind === 'street' && canSellHouse(gameState, board, debtorId, tileIndex).ok;
      const canMort = canMortgage(gameState, board, debtorId, tileIndex).ok;
      if (!canSell && !canMort) return null;
      const sellProceeds = tile.kind === 'street' ? Math.floor(tile.houseCost / 2) : 0;
      const mortProceeds = getMortgageValue(board, tileIndex);
      return { tile, tileIndex, canSell, canMort, sellProceeds, mortProceeds };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort(
      (a, b) =>
        (b.canSell ? b.sellProceeds : b.mortProceeds) -
        (a.canSell ? a.sellProceeds : a.mortProceeds),
    );

  if (actionRows.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-bold tracking-wider text-amber-300/80 uppercase">
        {t.debtQuickLiquidate}
      </div>
      <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
        {actionRows.map((row) => (
          <div
            key={row.tileIndex}
            className="game-panel-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
          >
            <span className="flex min-w-0 items-center gap-2">
              <ColorGroupDot tile={row.tile} />
              <span className="truncate font-semibold text-amber-50">
                {row.tile.name[language]}
              </span>
            </span>
            <div className="flex shrink-0 gap-1.5">
              {row.canSell && (
                <GameButton
                  variant="gold"
                  size="sm"
                  onClick={() =>
                    onDispatch({ type: 'SELL_HOUSE', playerId: debtorId, tileIndex: row.tileIndex })
                  }
                >
                  − {t.sellHouse} (+{formatMoney(row.sellProceeds, board.currencySymbol)})
                </GameButton>
              )}
              {row.canMort && (
                <GameButton
                  variant="wood"
                  size="sm"
                  onClick={() =>
                    onDispatch({
                      type: 'MORTGAGE_PROPERTY',
                      playerId: debtorId,
                      tileIndex: row.tileIndex,
                    })
                  }
                >
                  {t.mortgage} (+{formatMoney(row.mortProceeds, board.currencySymbol)})
                </GameButton>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Smart debt-settlement modal with survival analysis, minimal-loss 1-click plan, and quick liquidation. */
export function DebtAssistantModal({
  open,
  gameState,
  board,
  language,
  debtorId,
  canUndo,
  canProposeTrade,
  onDispatch,
  onDispatchBatch,
  onUndo,
  onOpenRescueTrade,
  onRequestBankruptcy,
  onClose,
}: DebtAssistantModalProps) {
  const t = useT(language);
  const debt = gameState.pendingDebt;
  if (!debt || debt.debtorId !== debtorId) {
    return (
      <ModalDialog open={false} title={t.debtAssistantTitle} onClose={onClose}>
        {null}
      </ModalDialog>
    );
  }

  const creditorLabel =
    debt.creditorId === 'bank'
      ? t.debtBankName
      : (gameState.players.find((p) => p.id === debt.creditorId)?.name ?? debt.creditorId);

  const analysis = analyzeDebtLiquidation(gameState, board, debtorId);

  return (
    <ModalDialog
      open={open}
      title={t.debtAssistantTitle}
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3.5">
        <DebtSummaryHeader
          creditorLabel={creditorLabel}
          debtAmount={analysis.debtAmount}
          currentCash={analysis.currentCash}
          shortfall={analysis.shortfall}
          maxLiquidity={analysis.maxLiquidationProceeds}
          currencySymbol={board.currencySymbol}
          t={t}
        />

        {!analysis.canSurvive && (
          <div className="rounded-xl border border-rose-400/50 bg-rose-950/60 p-3 text-xs font-semibold text-rose-200">
            {t.debtUnsurvivableWarning}
          </div>
        )}

        {analysis.canSurvive && analysis.recommendedSteps.length > 0 && (
          <RecommendedPlanCard
            steps={analysis.recommendedSteps}
            totalProceeds={analysis.recommendedTotalProceeds}
            cashAfterPlan={analysis.cashAfterPlan}
            board={board}
            language={language}
            debtorId={debtorId}
            onExecute={(cmds) => {
              onDispatchBatch(cmds);
              onClose();
            }}
          />
        )}

        {analysis.shortfall > 0 && (
          <QuickLiquidateList
            gameState={gameState}
            board={board}
            language={language}
            debtorId={debtorId}
            onDispatch={onDispatch}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/15 pt-3">
          <div className="flex flex-wrap gap-2">
            {canUndo && onUndo && (
              <GameButton variant="ghost" size="sm" onClick={onUndo}>
                {t.undoAction}
              </GameButton>
            )}
            {canProposeTrade && analysis.shortfall > 0 && (
              <GameButton variant="sky" size="sm" onClick={onOpenRescueTrade}>
                <GameIcon name="trade" className="h-3.5 w-3.5" />
                <span>{t.debtRescueSaleBtn}</span>
              </GameButton>
            )}
            <GameButton variant="rose" size="sm" onClick={onRequestBankruptcy}>
              {t.declareBankruptcy}
            </GameButton>
          </div>

          {analysis.shortfall === 0 && (
            <GameButton
              variant="emerald"
              size="md"
              data-testid="debt-settle-now-btn"
              onClick={() => {
                onDispatch({ type: 'SETTLE_DEBT', playerId: debtorId });
                onClose();
              }}
            >
              <GameIcon name="check" className="h-4 w-4" />
              <span>
                {t.settleDebt} ({formatMoney(analysis.debtAmount, board.currencySymbol)})
              </span>
            </GameButton>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
