import { type GameState, getBoardConfig, getGroupTiles, type Language } from '@bil/engine';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon, TitleDeedCard } from '../primitives';
import { DeedRentPreview } from './_internal/DeedRentPreview';
import {
  type CommandDispatch,
  evaluatePropertyActions,
  getOwnerActionHint,
} from './_internal/propertyActions';
import {
  TileDeedActions,
  TileOwnershipStats,
  TileQuickTradeButton,
} from './_internal/TileInspectorParts';

interface TileInspectorCardProps {
  gameState: GameState;
  language: Language;
  tileIndex: number;
  actingPlayerId: string;
  canProposeTrade?: boolean;
  onQuickTradeTile?: (ownerId: string, tileIndex: number) => void;
  onDispatch: CommandDispatch;
  onClose: () => void;
}

function resolveDeedEyebrow(
  tileKind: ReturnType<typeof getBoardConfig>['tiles'][number]['kind'],
  t: ReturnType<typeof useT>,
): string {
  if (tileKind === 'street') return t.deedBannerTitle;
  if (tileKind === 'station') return t.propStationsGroup;
  if (tileKind === 'utility') return t.propUtilitiesGroup;
  return '';
}

function computeTileInspectorData(
  gameState: GameState,
  board: ReturnType<typeof getBoardConfig>,
  tile: ReturnType<typeof getBoardConfig>['tiles'][number],
  tileIndex: number,
  actingPlayerId: string,
  language: Language,
  notYourTurnHint: string,
) {
  const own = gameState.properties[String(tileIndex)];
  const owner = own ? (gameState.players.find((p) => p.id === own.ownerId) ?? null) : null;
  const isActingOwner = own?.ownerId === actingPlayerId;
  const rentEarned = gameState.stats.rentEarnedByTile[String(tileIndex)] ?? 0;

  const groupTiles = tile.kind === 'street' ? getGroupTiles(board, tile.group) : [];
  const ownedInGroup = own
    ? groupTiles.filter((gt) => gameState.properties[String(gt.index)]?.ownerId === own.ownerId)
        .length
    : 0;

  const checks = isActingOwner
    ? evaluatePropertyActions(gameState, board, actingPlayerId, tileIndex)
    : null;

  let disabledHint = '';
  if (checks) {
    disabledHint = getOwnerActionHint(own, tile, checks, language, false);
  } else if (owner && !owner.isBot) {
    disabledHint = notYourTurnHint;
  }

  return {
    own,
    owner,
    rentEarned,
    groupTotal: groupTiles.length,
    ownedInGroup,
    checks,
    disabledHint,
  };
}

/** Floating tabletop Title Deed inspector displaying rent schedules, ownership stats, and property actions. */
export function TileInspectorCard({
  gameState,
  language,
  tileIndex,
  actingPlayerId,
  canProposeTrade,
  onQuickTradeTile,
  onDispatch,
  onClose,
}: TileInspectorCardProps) {
  const t = useT(language);
  const board = getBoardConfig(gameState.mapId);
  const tile = board.tiles[tileIndex];
  if (!tile) return null;

  const { own, owner, rentEarned, groupTotal, ownedInGroup, checks, disabledHint } =
    computeTileInspectorData(
      gameState,
      board,
      tile,
      tileIndex,
      actingPlayerId,
      language,
      t.notYourTurnHint,
    );

  const priceBadge =
    'price' in tile ? (
      <span className="inline-flex items-center rounded-full border border-amber-200/50 bg-[#231b15]/80 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200 tabular-nums shadow-sm">
        {board.currencySymbol}
        {tile.price}
      </span>
    ) : undefined;

  return (
    <div className="game-panel animate-fade-slide-down w-72 rounded-2xl p-2.5 text-amber-50">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className="game-font-display text-[11px] font-bold tracking-[0.14em] text-amber-300/90 uppercase">
          {tile.kind === 'street' ? t.colorGroupNames[tile.group] : t.deedBannerTitle}
        </span>
        <GameButton
          variant="ghost"
          size="sm"
          aria-label={t.close}
          onClick={onClose}
          className="rounded-lg p-1 text-amber-200/80 hover:text-amber-50"
        >
          <GameIcon name="close" className="h-3.5 w-3.5" />
        </GameButton>
      </div>

      <TitleDeedCard
        tile={tile}
        eyebrow={resolveDeedEyebrow(tile.kind, t)}
        title={tile.name[language]}
        priceBadge={priceBadge}
        mortgaged={Boolean(own?.mortgaged)}
        mortgagedLabel={t.mortgaged}
        compact
      >
        <DeedRentPreview
          tile={tile}
          currencySymbol={board.currencySymbol}
          language={language}
          variant="full"
        />
      </TitleDeedCard>

      <div className="game-panel-inset mt-2.5 rounded-xl p-2.5">
        <TileOwnershipStats
          tile={tile}
          owner={owner}
          ownedInGroup={ownedInGroup}
          groupTotal={groupTotal}
          rentEarned={rentEarned}
          currencySymbol={board.currencySymbol}
          language={language}
        />

        {checks && (
          <TileDeedActions
            tile={tile}
            tileIndex={tileIndex}
            own={own}
            actingPlayerId={actingPlayerId}
            checks={checks}
            currencySymbol={board.currencySymbol}
            language={language}
            onDispatch={onDispatch}
          />
        )}

        {disabledHint && (
          <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-400/20 bg-amber-500/10 px-2 py-1.5 text-[11px] leading-snug text-amber-200">
            <GameIcon name="help" className="mt-0.5 h-3.5 w-3.5 text-amber-300" />
            <span>{disabledHint}</span>
          </div>
        )}

        {owner && !owner.isBot && (
          <div className="mt-2">
            <GameButton
              variant={
                gameState.tradeBlockedTiles?.[owner.id]?.includes(tileIndex) ? 'gold' : 'ghost'
              }
              size="sm"
              className="w-full"
              onClick={() =>
                onDispatch({
                  type: 'UPDATE_TRADE_PREFERENCES',
                  playerId: owner.id,
                  toggleNotForSaleTile: tileIndex,
                })
              }
            >
              <span>
                {gameState.tradeBlockedTiles?.[owner.id]?.includes(tileIndex)
                  ? t.tradeUnlockNotForSale
                  : t.tradeToggleNotForSale}
              </span>
            </GameButton>
          </div>
        )}

        <TileQuickTradeButton
          gameState={gameState}
          board={board}
          tile={tile}
          tileIndex={tileIndex}
          owner={owner}
          actingPlayerId={actingPlayerId}
          canProposeTrade={canProposeTrade}
          language={language}
          onQuickTradeTile={onQuickTradeTile}
        />
      </div>
    </div>
  );
}
