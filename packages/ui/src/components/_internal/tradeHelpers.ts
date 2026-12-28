import { type BoardConfig, type GameState, groupHasAnyHouses, type TradeOffer } from '@bil/engine';
import { clamp } from '@bil/shared';
import type { TradePrefill } from '../../types';

export interface TradeDraftState {
  partnerId: string;
  offerCash: number;
  requestCash: number;
  offerTiles: number[];
  requestTiles: number[];
  offerJailCards: number;
  requestJailCards: number;
}

function isTileLockedByHouses(
  gameState: GameState,
  board: BoardConfig,
  tileIndex: number,
): boolean {
  const tile = board.tiles[tileIndex];
  return tile?.kind === 'street' && groupHasAnyHouses(gameState, board, tile.group);
}

export function partitionOwnerTiles(
  gameState: GameState,
  board: BoardConfig,
  ownerId: string,
): { tradable: number[]; locked: number[] } {
  const tradable: number[] = [];
  const locked: number[] = [];
  for (const [idxStr, own] of Object.entries(gameState.properties)) {
    if (own.ownerId !== ownerId) continue;
    const idx = Number(idxStr);
    if (!board.tiles[idx]) continue;
    if (isTileLockedByHouses(gameState, board, idx)) {
      locked.push(idx);
    } else {
      tradable.push(idx);
    }
  }
  return { tradable, locked };
}

function clampInt(value: number | undefined, max: number): number {
  return clamp(Math.floor(value ?? 0), 0, max);
}

function filterAllowedTiles(indices: number[] | undefined, allowed: number[]): number[] {
  return (indices ?? []).filter((idx) => allowed.includes(idx));
}

export function createEmptyTradeDraft(partnerId: string): TradeDraftState {
  return {
    partnerId,
    offerCash: 0,
    requestCash: 0,
    offerTiles: [],
    requestTiles: [],
    offerJailCards: 0,
    requestJailCards: 0,
  };
}

export function computeInitialTradeDraft(
  gameState: GameState,
  board: BoardConfig,
  proposerId: string,
  prefill: TradePrefill | null | undefined,
): TradeDraftState {
  const partners = gameState.players.filter((p) => !p.bankrupt && p.id !== proposerId);
  const defaultPartnerId = partners[0]?.id ?? '';
  if (!prefill) {
    return createEmptyTradeDraft(defaultPartnerId);
  }

  const hasPrefillPartner = Boolean(
    prefill.partnerId && partners.some((p) => p.id === prefill.partnerId),
  );
  const targetPartnerId =
    hasPrefillPartner && prefill.partnerId ? prefill.partnerId : defaultPartnerId;

  const targetPartner = gameState.players.find((p) => p.id === targetPartnerId);
  const proposerPlayer = gameState.players.find((p) => p.id === proposerId);
  const myTradable = partitionOwnerTiles(gameState, board, proposerId).tradable;
  const partnerTradable = targetPartnerId
    ? partitionOwnerTiles(gameState, board, targetPartnerId).tradable
    : [];

  return {
    partnerId: targetPartnerId,
    offerCash: clampInt(prefill.offerCash, proposerPlayer?.cash ?? 0),
    requestCash: clampInt(prefill.requestCash, targetPartner?.cash ?? 0),
    offerTiles: filterAllowedTiles(prefill.offerTileIndices, myTradable),
    requestTiles: filterAllowedTiles(prefill.requestTileIndices, partnerTradable),
    offerJailCards: clampInt(prefill.offerJailCards, proposerPlayer?.jailFreeCards ?? 0),
    requestJailCards: clampInt(prefill.requestJailCards, targetPartner?.jailFreeCards ?? 0),
  };
}

export function hasTradeOfferContent(offer: TradeOffer | null): boolean {
  if (!offer) return false;
  return (
    offer.offerCash > 0 ||
    offer.requestCash > 0 ||
    offer.offerTileIndices.length > 0 ||
    offer.requestTileIndices.length > 0 ||
    offer.offerJailCards > 0 ||
    offer.requestJailCards > 0
  );
}
