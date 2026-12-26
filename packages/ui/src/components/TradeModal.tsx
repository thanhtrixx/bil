import {
  type BoardConfig,
  evaluateBotTradeDecision,
  evaluateTradeFairness,
  type GameState,
  getBoardConfig,
  type Language,
  type PlayerState,
  type TradeOffer,
  validateTradeOffer,
} from '@bil/engine';
import { useEffect, useRef, useState } from 'react';
import { translateRuleReason, type UI_COPY, useT } from '../i18n/translations';
import { GameButton, GameIcon, TokenIcon } from '../primitives';
import type { TradePrefill } from '../types';
import type { CommandDispatch } from './_internal/propertyActions';
import {
  IncomingTradeView,
  TradeFairnessBar,
  TradeSideCard,
  type TradeSideConfig,
} from './_internal/TradeParts';
import {
  computeInitialTradeDraft,
  createEmptyTradeDraft,
  hasTradeOfferContent,
  partitionOwnerTiles,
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

function toggleListItem(list: number[], idx: number): number[] {
  return list.includes(idx) ? list.filter((x) => x !== idx) : [...list, idx];
}

function resolveDraftOffer(
  proposerId: string,
  partnerId: string,
  draft: TradeDraftState,
  validOfferTiles: number[],
  validRequestTiles: number[],
): TradeOffer | null {
  if (!partnerId) return null;
  return {
    id: 'draft',
    fromPlayerId: proposerId,
    toPlayerId: partnerId,
    offerCash: draft.offerCash,
    requestCash: draft.requestCash,
    offerTileIndices: validOfferTiles,
    requestTileIndices: validRequestTiles,
    offerJailCards: draft.offerJailCards,
    requestJailCards: draft.requestJailCards,
  };
}

function buildSideConfigs(opts: {
  t: (typeof UI_COPY)[Language];
  proposerId: string;
  effectivePartnerId: string;
  proposer: PlayerState | undefined;
  partner: PlayerState | undefined;
  draft: TradeDraftState;
  myPartition: { tradable: number[]; locked: number[] };
  partnerPartition: { tradable: number[]; locked: number[] };
  validOfferTiles: number[];
  validRequestTiles: number[];
  updateDraft: (patch: Partial<TradeDraftState>) => void;
}): TradeSideConfig[] {
  const {
    t,
    proposerId,
    effectivePartnerId,
    proposer,
    partner,
    draft,
    myPartition,
    partnerPartition,
    validOfferTiles,
    validRequestTiles,
    updateDraft,
  } = opts;

  return [
    {
      key: 'offer',
      title: t.yourOffer,
      titleClass: 'text-emerald-300',
      trayClass:
        'border-emerald-400/25 bg-gradient-to-b from-[#0d221b]/90 via-[#151a16]/92 to-[#120d0a]/95',
      activeClass:
        'border-emerald-400/75 bg-emerald-500/25 text-emerald-100 shadow-[0_0_10px_rgba(16,185,129,0.2)]',
      ownerId: proposerId,
      owner: proposer,
      maxCash: proposer?.cash ?? 0,
      cashValue: draft.offerCash,
      onChangeCash: (val) => updateDraft({ offerCash: val }),
      cashTestId: 'trade-offer-cash',
      tileTestIdPrefix: 'trade-offer-tile',
      maxJailCards: proposer?.jailFreeCards ?? 0,
      jailCardsValue: draft.offerJailCards,
      onChangeJailCards: (val) => updateDraft({ offerJailCards: val }),
      tiles: myPartition.tradable,
      selectedTiles: validOfferTiles,
      onToggleTile: (idx) => updateDraft({ offerTiles: toggleListItem(validOfferTiles, idx) }),
      lockedTiles: myPartition.locked,
    },
    {
      key: 'request',
      title: `${t.theirOffer} (${partner?.name ?? ''})`,
      titleClass: 'text-amber-300',
      trayClass:
        'border-amber-400/25 bg-gradient-to-b from-[#291b10]/90 via-[#1b1410]/92 to-[#120d0a]/95',
      activeClass:
        'border-amber-400/75 bg-amber-500/25 text-amber-100 shadow-[0_0_10px_rgba(245,158,11,0.2)]',
      ownerId: effectivePartnerId,
      owner: partner,
      maxCash: partner?.cash ?? 0,
      cashValue: draft.requestCash,
      onChangeCash: (val) => updateDraft({ requestCash: val }),
      cashTestId: 'trade-request-cash',
      tileTestIdPrefix: 'trade-request-tile',
      maxJailCards: partner?.jailFreeCards ?? 0,
      jailCardsValue: draft.requestJailCards,
      onChangeJailCards: (val) => updateDraft({ requestJailCards: val }),
      tiles: partnerPartition.tradable,
      selectedTiles: validRequestTiles,
      onToggleTile: (idx) => updateDraft({ requestTiles: toggleListItem(validRequestTiles, idx) }),
      lockedTiles: partnerPartition.locked,
    },
  ];
}

function TradePartnerSelector({
  partners,
  effectivePartnerId,
  currencySymbol,
  onSelect,
}: {
  partners: PlayerState[];
  effectivePartnerId: string;
  currencySymbol: string;
  onSelect: (partnerId: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {partners.map((p) => {
        const selected = effectivePartnerId === p.id;
        return (
          <button
            key={p.id}
            type="button"
            data-testid={`trade-partner-${p.id}`}
            onClick={() => onSelect(p.id)}
            className={`game-btn rounded-xl px-3 py-1.5 text-xs ${
              selected
                ? 'game-btn-gold border-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.28)]'
                : 'game-btn-wood'
            }`}
          >
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/40 text-white"
              style={{ backgroundColor: p.color }}
            >
              <TokenIcon token={p.token} className="h-3 w-3" />
            </span>
            <span>{p.name}</span>
            <span className={`tabular-nums ${selected ? 'text-[#3a2508]' : 'text-amber-200/75'}`}>
              ({currencySymbol}
              {p.cash})
            </span>
          </button>
        );
      })}
    </div>
  );
}

function BotLikelihoodBadge({
  gameState,
  partner,
  draftOffer,
  isValid,
  t,
}: {
  gameState: GameState;
  partner: PlayerState | undefined;
  draftOffer: TradeOffer | null;
  isValid: boolean;
  t: (typeof UI_COPY)[Language];
}) {
  if (!partner?.isBot || !draftOffer || !isValid) return null;
  const decision = evaluateBotTradeDecision(gameState, partner.id, draftOffer);
  const label = decision.accept
    ? t.tradeBotLikelyAccept
    : decision.reason === 'protects_monopoly'
      ? t.tradeBotLikelyRejectMonopoly
      : t.tradeBotLikelyRejectLow;
  const tone = decision.accept
    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
    : decision.reason === 'protects_monopoly'
      ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
      : 'border-amber-400/45 bg-amber-500/15 text-amber-200';

  return (
    <div
      data-testid="trade-bot-likelihood"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tone}`}
    >
      <GameIcon name={decision.accept ? 'check' : 'help'} className="h-3.5 w-3.5" />
      <span>{label}</span>
    </div>
  );
}

function computeAutoBalancePatch(
  delta: number,
  proposer: PlayerState | undefined,
  partner: PlayerState | undefined,
  draft: TradeDraftState,
): Partial<TradeDraftState> | null {
  if (!proposer || !partner || delta === 0) return null;
  if (delta < 0) {
    return { offerCash: Math.min(proposer.cash, draft.offerCash - delta) };
  }
  return { requestCash: Math.min(partner.cash, draft.requestCash + delta) };
}

function isEmptyDraft(offer: TradeOffer | null): boolean {
  if (!offer) return true;
  return (
    offer.offerCash === 0 &&
    offer.requestCash === 0 &&
    offer.offerTileIndices.length === 0 &&
    offer.requestTileIndices.length === 0
  );
}

function prepareTradeDraftModel(
  gameState: GameState,
  board: BoardConfig,
  proposerId: string,
  draft: TradeDraftState,
  partners: PlayerState[],
) {
  const isDebtSaleMode = gameState.phase === 'DEBT_RESOLUTION';
  const effectivePartnerId = partners.some((p) => p.id === draft.partnerId)
    ? draft.partnerId
    : (partners[0]?.id ?? '');
  const proposer = gameState.players.find((p) => p.id === proposerId);
  const partner = gameState.players.find((p) => p.id === effectivePartnerId);

  const myPartition = partitionOwnerTiles(gameState, board, proposerId);
  const partnerPartition =
    !isDebtSaleMode && effectivePartnerId
      ? partitionOwnerTiles(gameState, board, effectivePartnerId)
      : { tradable: [], locked: [] };

  const validOfferTiles = draft.offerTiles.filter((idx) => myPartition.tradable.includes(idx));
  const validRequestTiles = draft.requestTiles.filter((idx) =>
    partnerPartition.tradable.includes(idx),
  );
  const effectiveDraft = isDebtSaleMode ? { ...draft, offerCash: 0 } : draft;
  const draftOffer = resolveDraftOffer(
    proposerId,
    effectivePartnerId,
    effectiveDraft,
    validOfferTiles,
    validRequestTiles,
  );
  const draftValidation = draftOffer
    ? validateTradeOffer(gameState, board, draftOffer)
    : { ok: false as const, error: 'Empty trade offer' };
  const draftFairness =
    draftOffer && hasTradeOfferContent(draftOffer)
      ? evaluateTradeFairness(gameState, board, draftOffer)
      : null;

  return {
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
  };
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
