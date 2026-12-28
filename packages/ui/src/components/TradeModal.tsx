import { type BoardConfig, type GameState, getBoardConfig, type Language } from '@bil/engine';
import { useEffect, useRef, useState } from 'react';
import { translateRuleReason, useT } from '../i18n/translations';
import { GameButton, GameIcon } from '../primitives';
import type { TradePrefill } from '../types';
import type { CommandDispatch } from './_internal/propertyActions';
import {
  BotLikelihoodBadge,
  buildSideConfigs,
  computeAutoBalancePatch,
  isEmptyDraft,
  prepareTradeDraftModel,
  TradePartnerSelector,
} from './_internal/TradeModalParts';
import { IncomingTradeView, TradeFairnessBar, TradeSideCard } from './_internal/TradeParts';
import {
  computeInitialTradeDraft,
  createEmptyTradeDraft,
  type TradeDraftState,
} from './_internal/tradeHelpers';
import { ModalDialog } from './ModalDialog';

interface TradeModalProps {
  open: boolean;
  gameState: GameState;
  language: Language;
  proposerId: string;
  localPlayerId?: string | null;
  prefill?: TradePrefill | null;
  lastRejectedPrefill?: TradePrefill | null;
  suppressIncoming?: boolean;
  onCounterOffer?: (prefill: TradePrefill) => void;
  onDispatch: CommandDispatch;
  onClose: () => void;
}

function TradeDraftBody({
  open,
  gameState,
  board,
  language,
  proposerId,
  prefill,
  lastRejectedPrefill,
  onDispatch,
  onClose,
}: {
  open: boolean;
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  proposerId: string;
  localPlayerId?: string | null;
  prefill?: TradePrefill | null;
  lastRejectedPrefill?: TradePrefill | null;
  onDispatch: CommandDispatch;
  onClose: () => void;
}) {
  const t = useT(language);
  const partners = gameState.players.filter((p) => !p.bankrupt && p.id !== proposerId);
  const [draft, setDraft] = useState<TradeDraftState>(() =>
    createEmptyTradeDraft(partners[0]?.id ?? ''),
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const latestStateRef = useRef({ gameState, board });
  latestStateRef.current = { gameState, board };

  useEffect(() => {
    if (!open) return;
    const { gameState: latestState, board: latestBoard } = latestStateRef.current;
    setDraft(computeInitialTradeDraft(latestState, latestBoard, proposerId, prefill));
    setErrorMsg(null);
  }, [open, proposerId, prefill]);

  const model = prepareTradeDraftModel(gameState, board, proposerId, draft, partners);
  const {
    isDebtSaleMode,
    effectivePartnerId,
    proposer,
    partner,
    myPartition,
    partnerPartition,
    validOfferTiles,
    validRequestTiles,
    effectiveDraft,
    draftOffer,
    draftValidation,
    draftFairness,
  } = model;

  const updateDraft = (patch: Partial<TradeDraftState>) => {
    setErrorMsg(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleAutoBalance = () => {
    if (!draftFairness) return;
    const patch = computeAutoBalancePatch(draftFairness.delta, proposer, partner, draft);
    if (patch) updateDraft(patch);
  };

  const [offerSide, requestSide] = buildSideConfigs({
    t,
    proposerId,
    effectivePartnerId,
    proposer,
    partner,
    draft: effectiveDraft,
    myPartition,
    partnerPartition,
    validOfferTiles,
    validRequestTiles,
    updateDraft,
  });
  if (isDebtSaleMode && offerSide) offerSide.maxCash = 0;

  const handlePropose = () => {
    if (!draftOffer) return;
    const result = onDispatch({
      type: 'PROPOSE_TRADE',
      playerId: proposerId,
      offer: { ...draftOffer, id: `tr_${Date.now()}` },
    });
    if (result && !result.ok) {
      setErrorMsg(translateRuleReason(result.error, language));
      return;
    }
    onClose();
  };

  const canRestoreRejected = Boolean(lastRejectedPrefill && isEmptyDraft(draftOffer));

  return (
    <div className="space-y-4">
      {isDebtSaleMode && (
        <div className="rounded-xl border border-sky-400/40 bg-sky-950/50 px-3 py-2 text-xs text-sky-200">
          {t.tradeDebtSaleHint}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <TradePartnerSelector
          partners={partners}
          effectivePartnerId={effectivePartnerId}
          currencySymbol={board.currencySymbol}
          onSelect={(partnerId) =>
            updateDraft({
              partnerId,
              requestTiles: [],
              requestCash: 0,
              requestJailCards: 0,
            })
          }
        />
        {canRestoreRejected && lastRejectedPrefill && (
          <GameButton
            variant="ghost"
            size="sm"
            onClick={() =>
              setDraft(computeInitialTradeDraft(gameState, board, proposerId, lastRejectedPrefill))
            }
          >
            {t.tradeRestoreLastRejected}
          </GameButton>
        )}
      </div>

      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <TradeSideCard side={offerSide!} board={board} gameState={gameState} language={language} />
        <div className="flex items-center justify-center">
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-amber-400/50 bg-[#241a13] text-amber-300 shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
          >
            <GameIcon name="trade" className="h-4 w-4" />
          </span>
        </div>
        <TradeSideCard
          side={requestSide!}
          board={board}
          gameState={gameState}
          language={language}
        />
      </div>

      {draftFairness && (
        <TradeFairnessBar
          leftLabel={t.yourOffer}
          leftValue={draftFairness.offerValue}
          rightLabel={t.theirOffer}
          rightValue={draftFairness.requestValue}
          deltaForViewer={draftFairness.delta}
          viewerMonopolies={draftFairness.proposerCompletesMonopolies}
          otherMonopolies={draftFairness.recipientCompletesMonopolies}
          currencySymbol={board.currencySymbol}
          language={language}
          onAutoBalance={isDebtSaleMode ? undefined : handleAutoBalance}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <BotLikelihoodBadge
          gameState={gameState}
          partner={partner}
          draftOffer={draftOffer}
          isValid={draftValidation.ok}
          t={t}
        />
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-400/45 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-200">
          {errorMsg}
        </div>
      )}

      {!draftValidation.ok && !errorMsg && (
        <div className="flex items-center gap-1.5 text-xs text-amber-200/70">
          <GameIcon name="help" className="h-3.5 w-3.5 text-amber-300" />
          <span>{translateRuleReason(draftValidation.error, language)}</span>
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-amber-400/15 pt-3">
        <GameButton variant="ghost" size="md" onClick={onClose}>
          {t.cancel}
        </GameButton>
        <GameButton
          variant="gold"
          size="md"
          data-testid="trade-propose-btn"
          disabled={!effectivePartnerId || !draftValidation.ok}
          onClick={handlePropose}
        >
          <GameIcon name="trade" className="h-4 w-4" />
          <span>{t.propose}</span>
        </GameButton>
      </div>
    </div>
  );
}

/** Two-sided tabletop Deal Desk modal for proposing and responding to player trades. */
export function TradeModal({
  open,
  gameState,
  language,
  proposerId,
  localPlayerId,
  prefill,
  lastRejectedPrefill,
  suppressIncoming = false,
  onCounterOffer,
  onDispatch,
  onClose,
}: TradeModalProps) {
  const t = useT(language);
  const board = getBoardConfig(gameState.mapId);
  const pending = gameState.pendingTrade;
  const isIncoming = pending !== null && !suppressIncoming;
  const modalOpen = open || isIncoming;

  return (
    <ModalDialog
      open={modalOpen}
      title={isIncoming ? t.incomingTrade : t.tradeTitle}
      onClose={isIncoming ? undefined : onClose}
      dismissible={!isIncoming}
      maxWidthClass={isIncoming ? 'max-w-xl' : 'max-w-3xl'}
    >
      {isIncoming && pending ? (
        <IncomingTradeView
          pending={pending}
          gameState={gameState}
          board={board}
          language={language}
          localPlayerId={localPlayerId}
          onCounterOffer={onCounterOffer}
          onDispatch={onDispatch}
        />
      ) : (
        <TradeDraftBody
          open={open}
          gameState={gameState}
          board={board}
          language={language}
          proposerId={proposerId}
          prefill={prefill}
          lastRejectedPrefill={lastRejectedPrefill}
          onDispatch={onDispatch}
          onClose={onClose}
        />
      )}
    </ModalDialog>
  );
}
