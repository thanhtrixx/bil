import {
  COLOR_GROUP_HEX,
  COLOR_GROUPS,
  calculateNetWorth,
  type GameState,
  getBoardConfig,
  getGroupTiles,
  groupHasAnyHouses,
  hasMonopoly,
  type Language,
  type PlayerState,
} from '@bil/engine';
import type { ReactNode } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon, PropertyRowItem, TokenIcon } from '../primitives';
import { ModalDialog } from './ModalDialog';

interface PlayerPortfolioModalProps {
  open: boolean;
  gameState: GameState;
  language: Language;
  playerId: string | null;
  actingPlayerId: string;
  canProposeTrade: boolean;
  onQuickTradePlayer: (partnerId: string) => void;
  onQuickTradeTile: (partnerId: string, tileIndex: number) => void;
  onSelectTile?: (tileIndex: number) => void;
  onClose: () => void;
}

function MetricTile({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: ReactNode;
  valueClass: string;
}) {
  return (
    <div className="game-panel-inset rounded-xl border border-amber-400/15 p-2.5">
      <div className="text-[11px] font-medium text-amber-200/70">{label}</div>
      <div className={`game-font-display mt-0.5 text-sm font-extrabold tabular-nums ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}

function PlayerStatusBadge({ player, language }: { player: PlayerState; language: Language }) {
  const t = useT(language);
  if (player.bankrupt) {
    return (
      <span className="rounded-full border border-rose-400/50 bg-rose-950/70 px-2 py-0.5 text-[11px] font-bold text-rose-200">
        {t.bankruptBadge}
      </span>
    );
  }
  if (player.inJail) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
        <GameIcon name="jail" className="h-3 w-3" />
        {t.inJailBadge}
      </span>
    );
  }
  return (
    <span className="rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
      {t.portfolioActiveStatus}
    </span>
  );
}

/** Player asset portfolio modal showing net worth, grouped properties, rent earned, and quick-trade triggers. */
export function PlayerPortfolioModal({
  open,
  gameState,
  language,
  playerId,
  actingPlayerId,
  canProposeTrade,
  onQuickTradePlayer,
  onQuickTradeTile,
  onSelectTile,
  onClose,
}: PlayerPortfolioModalProps) {
  const t = useT(language);
  const player = playerId ? gameState.players.find((p) => p.id === playerId) : undefined;

  if (!player) {
    return (
      <ModalDialog open={open} title={t.portfolioTitle} onClose={onClose} maxWidthClass="max-w-2xl">
        <p className="py-6 text-center text-sm text-amber-200/60">{t.noData}</p>
      </ModalDialog>
    );
  }

  const board = getBoardConfig(gameState.mapId);
  const netWorth = calculateNetWorth(gameState, player.id);
  const rentCollected = gameState.stats.rentCollectedByPlayer[player.id] ?? 0;
  const canTradeWithThisPlayer =
    player.id !== actingPlayerId && !player.bankrupt && canProposeTrade;

  const ownedIndices = Object.entries(gameState.properties)
    .filter(([, own]) => own.ownerId === player.id)
    .map(([idx]) => Number(idx))
    .sort((a, b) => a - b);

  const streetGroupsOwned = COLOR_GROUPS.map((group) => {
    const groupTiles = getGroupTiles(board, group);
    const ownedInGroup = groupTiles.filter((gt) => ownedIndices.includes(gt.index));
    return {
      group,
      totalInGroup: groupTiles.length,
      ownedTiles: ownedInGroup,
      isMonopoly: hasMonopoly(gameState, board, player.id, group),
      hasHouses: groupHasAnyHouses(gameState, board, group),
    };
  }).filter((g) => g.ownedTiles.length > 0);

  const specialSections = [
    {
      key: 'stations',
      title: t.propStationsGroup,
      icon: 'map' as const,
      total: 4,
      tiles: ownedIndices.map((idx) => board.tiles[idx]!).filter((tl) => tl.kind === 'station'),
    },
    {
      key: 'utilities',
      title: t.propUtilitiesGroup,
      icon: 'bolt' as const,
      total: 2,
      tiles: ownedIndices.map((idx) => board.tiles[idx]!).filter((tl) => tl.kind === 'utility'),
    },
  ];

  const renderPortfolioTileRow = (
    tile: (typeof board.tiles)[number],
    opts: {
      includeHouses?: boolean;
      tradeDisabled?: boolean;
      tradeTitle?: string;
      allowSelect?: boolean;
    },
  ) => {
    const own = gameState.properties[String(tile.index)]!;
    const earned = gameState.stats.rentEarnedByTile[String(tile.index)] ?? 0;
    return (
      <PropertyRowItem
        key={tile.index}
        name={tile.name[language]}
        houses={opts.includeHouses ? own.houses : 0}
        mortgaged={own.mortgaged}
        mortgagedLabel={t.mortgaged}
        rentEarnedLabel={t.rentEarned}
        currencySymbol={board.currencySymbol}
        rentEarned={earned}
        onSelect={opts.allowSelect && onSelectTile ? () => onSelectTile(tile.index) : undefined}
        action={
          canTradeWithThisPlayer ? (
            <GameButton
              variant="wood"
              size="sm"
              disabled={opts.tradeDisabled}
              title={opts.tradeTitle}
              onClick={() => onQuickTradeTile(player.id, tile.index)}
            >
              <GameIcon name="trade" className="h-3 w-3 text-amber-300" />
              <span>{t.tradeQuickOffer}</span>
            </GameButton>
          ) : undefined
        }
      />
    );
  };

  return (
    <ModalDialog
      open={open}
      title={`${t.portfolioTitle}: ${player.name}`}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <div className="game-panel-inset mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 p-3.5">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-amber-300/60 text-white shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
            style={{ backgroundColor: player.color }}
          >
            <TokenIcon token={player.token} className="h-6 w-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="game-font-display text-lg font-extrabold text-amber-50">
                {player.name}
              </span>
              <span className="rounded border border-amber-400/25 bg-[#2a1f18] px-1.5 py-0.5 text-[10px] font-bold text-amber-200 uppercase">
                {player.isBot ? t.bot : t.human}
              </span>
              <PlayerStatusBadge player={player} language={language} />
            </div>
          </div>
        </div>

        {canTradeWithThisPlayer && (
          <GameButton
            variant="gold"
            size="sm"
            data-testid="portfolio-trade-btn"
            onClick={() => onQuickTradePlayer(player.id)}
          >
            <GameIcon name="trade" className="h-3.5 w-3.5" />
            <span>{t.portfolioTradeWith}</span>
          </GameButton>
        )}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <MetricTile
          label={t.portfolioCash}
          value={`${board.currencySymbol}${player.cash.toLocaleString()}`}
          valueClass="text-emerald-300"
        />
        <MetricTile
          label={t.netWorth}
          value={`${board.currencySymbol}${netWorth.toLocaleString()}`}
          valueClass="text-amber-300"
        />
        <MetricTile
          label={t.rentCollectedLabel}
          value={`${board.currencySymbol}${rentCollected.toLocaleString()}`}
          valueClass="text-sky-300"
        />
        <MetricTile
          label={t.portfolioJailCards}
          value={
            <span className="inline-flex items-center gap-1.5">
              <GameIcon name="ticket" className="h-3.5 w-3.5 text-sky-300" />
              {player.jailFreeCards}
            </span>
          }
          valueClass="text-amber-50"
        />
      </div>

      {ownedIndices.length === 0 ? (
        <p className="py-8 text-center text-sm text-amber-200/60">{t.portfolioNoProperties}</p>
      ) : (
        <div className="space-y-3">
          {streetGroupsOwned.map((grp) => (
            <div
              key={grp.group}
              className="rounded-xl border border-amber-400/20 bg-[#211812]/80 p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3.5 w-3.5 rounded-sm border border-amber-200/45"
                    style={{ backgroundColor: COLOR_GROUP_HEX[grp.group] }}
                  />
                  <span className="game-font-display text-xs font-bold text-amber-50">
                    {t.colorGroupNames[grp.group]}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                    grp.isMonopoly
                      ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                      : 'bg-[#140f0c] text-amber-200/75'
                  }`}
                >
                  {grp.isMonopoly && <GameIcon name="crown" className="h-3 w-3 text-amber-300" />}
                  {grp.isMonopoly
                    ? t.monopolyBadge
                    : `${grp.ownedTiles.length}/${grp.totalInGroup}`}
                </span>
              </div>

              <div className="space-y-1.5">
                {grp.ownedTiles.map((tile) =>
                  renderPortfolioTileRow(tile, {
                    includeHouses: true,
                    tradeDisabled: grp.hasHouses,
                    tradeTitle: grp.hasHouses ? t.tradeLockedHint : t.portfolioQuickTradeTile,
                    allowSelect: true,
                  }),
                )}
              </div>
            </div>
          ))}

          {specialSections.map(
            (section) =>
              section.tiles.length > 0 && (
                <div
                  key={section.key}
                  className="rounded-xl border border-amber-400/20 bg-[#211812]/80 p-3"
                >
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="game-font-display flex items-center gap-1.5 font-bold text-amber-50">
                      <GameIcon name={section.icon} className="h-3.5 w-3.5 text-amber-300" />
                      {section.title}
                    </span>
                    <span className="rounded-full bg-[#140f0c] px-2 py-0.5 text-[11px] font-bold text-amber-200/75 tabular-nums">
                      {section.tiles.length}/{section.total}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {section.tiles.map((tile) => renderPortfolioTileRow(tile, {}))}
                  </div>
                </div>
              ),
          )}
        </div>
      )}
    </ModalDialog>
  );
}
