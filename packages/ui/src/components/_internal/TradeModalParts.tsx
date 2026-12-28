import {
  type BoardConfig,
  evaluateBotTradeDecision,
  evaluateTradeFairness,
  type GameState,
  type Language,
  type PlayerState,
  type TradeOffer,
  validateTradeOffer,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import type { UI_COPY } from '../../i18n/translations';
import { GameIcon, PlayerMedallion } from '../../primitives';
import type { TradeSideConfig } from './TradeParts';
import { hasTradeOfferContent, partitionOwnerTiles, type TradeDraftState } from './tradeHelpers';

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

/** Construct the left (offer) and right (request) side tray descriptors for TradeModal. */
export function buildSideConfigs(opts: {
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

/** Button strip for selecting the trade counterparty inside TradeModal. */
export function TradePartnerSelector({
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
            <PlayerMedallion player={p} size="xs" className="border-white/40" />
            <span>{p.name}</span>
            <span className={`tabular-nums ${selected ? 'text-[#3a2508]' : 'text-amber-200/75'}`}>
              ({formatMoney(p.cash, currencySymbol)})
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Indicator badge estimating whether a bot partner will accept the current trade draft. */
export function BotLikelihoodBadge({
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

/** Compute a cash patch that balances the current trade draft delta within player funds. */
export function computeAutoBalancePatch(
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

/** Return true when the draft offer has no cash or property tiles on either side. */
export function isEmptyDraft(offer: TradeOffer | null): boolean {
  if (!offer) return true;
  return (
    offer.offerCash === 0 &&
    offer.requestCash === 0 &&
    offer.offerTileIndices.length === 0 &&
    offer.requestTileIndices.length === 0
  );
}

/** Derive validated draft offer, partitions, and fairness readout for TradeModal. */
export function prepareTradeDraftModel(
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
