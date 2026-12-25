import {
  type BoardConfig,
  COLOR_GROUP_HEX,
  COLOR_GROUPS,
  type ColorGroup,
  type GameState,
  getGroupTiles,
  type Language,
  type PropertyOwnership,
  planBuildGroupRound,
  planSellGroupRound,
  type StreetTileConfig,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { translateRuleReason, type UI_COPY, useT } from '../../i18n/translations';
import { BuildingBadge, GameButton, GameIcon } from '../../primitives';
import {
  type CommandDispatch,
  evaluatePropertyActions,
  getOwnerActionHint,
  type PropertyActionChecks,
} from './propertyActions';

/** Active filter category inside PropertyManagerModal. */
export type PropertyFilter = 'all' | 'monopoly' | 'mortgaged';

type PropertyEntry = [string, PropertyOwnership];

/** Grouped deed ledger section rendered inside PropertyManagerModal. */
export interface PropertyGroupSection {
  key: string;
  group?: ColorGroup;
  label: string;
  colorHex: string;
  ownedCount: number;
  totalCount: number;
  isMonopoly: boolean;
  entries: PropertyEntry[];
}

function countOwnedTiles(gameState: GameState, playerId: string, tileIndices: number[]): number {
  return tileIndices.filter((idx) => gameState.properties[String(idx)]?.ownerId === playerId)
    .length;
}

function isMonopolyStreet(
  gameState: GameState,
  board: BoardConfig,
  playerId: string,
  tileIndex: number,
): boolean {
  const tile = board.tiles[tileIndex];
  if (tile?.kind !== 'street') return false;
  const groupTiles = getGroupTiles(board, tile.group);
  return (
    countOwnedTiles(
      gameState,
      playerId,
      groupTiles.map((gt) => gt.index),
    ) === groupTiles.length
  );
}

/** Filter owned property entries by all/monopoly/mortgaged tab selection. */
export function filterPropertyEntries(
  entries: PropertyEntry[],
  filter: PropertyFilter,
  gameState: GameState,
  board: BoardConfig,
  playerId: string,
): PropertyEntry[] {
  if (filter === 'mortgaged') {
    return entries.filter(([, own]) => own.mortgaged);
  }
  if (filter === 'monopoly') {
    return entries.filter(([idxStr]) =>
      isMonopolyStreet(gameState, board, playerId, Number(idxStr)),
    );
  }
  return entries;
}

function buildSpecialGroup(
  kind: 'station' | 'utility',
  key: string,
  label: string,
  filteredEntries: PropertyEntry[],
  gameState: GameState,
  board: BoardConfig,
  playerId: string,
): PropertyGroupSection | null {
  const entries = filteredEntries.filter(([idxStr]) => board.tiles[Number(idxStr)]?.kind === kind);
  if (entries.length === 0) return null;
  const allKindTiles = board.tiles.filter((tl) => tl.kind === kind);
  const ownedCount = countOwnedTiles(
    gameState,
    playerId,
    allKindTiles.map((tl) => tl.index),
  );
  return {
    key,
    label,
    colorHex: kind === 'station' ? '#475569' : '#0f766e',
    ownedCount,
    totalCount: allKindTiles.length,
    isMonopoly: false,
    entries,
  };
}

/** Partition filtered property entries into color groups, stations, and utilities. */
export function buildPropertyGroups(
  filteredEntries: PropertyEntry[],
  gameState: GameState,
  board: BoardConfig,
  playerId: string,
  t: (typeof UI_COPY)[Language],
): PropertyGroupSection[] {
  const groups: PropertyGroupSection[] = [];

  for (const group of COLOR_GROUPS) {
    const entries = filteredEntries.filter(([idxStr]) => {
      const tile = board.tiles[Number(idxStr)];
      return tile?.kind === 'street' && tile.group === group;
    });
    if (entries.length === 0) continue;
    const groupTiles = getGroupTiles(board, group);
    const ownedCount = countOwnedTiles(
      gameState,
      playerId,
      groupTiles.map((gt) => gt.index),
    );
    groups.push({
      key: `group-${group}`,
      group,
      label: t.colorGroupNames[group],
      colorHex: COLOR_GROUP_HEX[group],
      ownedCount,
      totalCount: groupTiles.length,
      isMonopoly: ownedCount === groupTiles.length,
      entries,
    });
  }

  const stations = buildSpecialGroup(
    'station',
    'stations',
    t.propStationsGroup,
    filteredEntries,
    gameState,
    board,
    playerId,
  );
  if (stations) groups.push(stations);

  const utilities = buildSpecialGroup(
    'utility',
    'utilities',
    t.propUtilitiesGroup,
    filteredEntries,
    gameState,
    board,
    playerId,
  );
  if (utilities) groups.push(utilities);

  return groups;
}

function PropertyStatusLabel({
  own,
  t,
}: {
  own: PropertyOwnership;
  t: (typeof UI_COPY)[Language];
}) {
  if (own.mortgaged) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-rose-400/50 bg-rose-950/70 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 uppercase">
        {t.mortgaged}
      </span>
    );
  }
  if (own.houses === 5) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-200">
        <BuildingBadge houses={5} />
        <span>{t.maxedHotel}</span>
      </span>
    );
  }
  if (own.houses > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-200 tabular-nums">
        <BuildingBadge houses={own.houses} />
        <span>×{own.houses}</span>
      </span>
    );
  }
  return <span className="text-xs text-amber-200/45">—</span>;
}

function PropertyStreetButtons({
  tile,
  tileIndex,
  houses,
  playerId,
  checks,
  currencySymbol,
  language,
  onDispatch,
}: {
  tile: StreetTileConfig;
  tileIndex: number;
  houses: number;
  playerId: string;
  checks: PropertyActionChecks;
  currencySymbol: string;
  language: Language;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  return (
    <>
      {houses < 5 && (
        <GameButton
          variant="emerald"
          size="sm"
          data-testid={`build-tile-${tileIndex}`}
          disabled={!checks.buildCheck.ok}
          title={translateRuleReason(checks.buildCheck.reason, language)}
          onClick={() => onDispatch({ type: 'BUILD_HOUSE', playerId, tileIndex })}
          className="tabular-nums"
        >
          <GameIcon name={houses === 4 ? 'hotel' : 'house'} className="h-3.5 w-3.5" />
          <span>
            + {houses === 4 ? t.upgradeHotel : t.buildHouse} ({currencySymbol}
            {tile.houseCost})
          </span>
        </GameButton>
      )}
      {houses > 0 && (
        <GameButton
          variant="gold"
          size="sm"
          data-testid={`sell-tile-${tileIndex}`}
          disabled={!checks.sellCheck.ok}
          title={translateRuleReason(checks.sellCheck.reason, language)}
          onClick={() => onDispatch({ type: 'SELL_HOUSE', playerId, tileIndex })}
          className="tabular-nums"
        >
          <span>
            − {t.sellHouse} (+{currencySymbol}
            {Math.floor(tile.houseCost / 2)})
          </span>
        </GameButton>
      )}
    </>
  );
}

function PropertyMortgageButton({
  mortgaged,
  tileIndex,
  playerId,
  checks,
  currencySymbol,
  language,
  onDispatch,
}: {
  mortgaged: boolean;
  tileIndex: number;
  playerId: string;
  checks: PropertyActionChecks;
  currencySymbol: string;
  language: Language;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  if (!mortgaged) {
    return (
      <GameButton
        variant="wood"
        size="sm"
        data-testid={`mortgage-tile-${tileIndex}`}
        disabled={!checks.mortCheck.ok}
        title={translateRuleReason(checks.mortCheck.reason, language)}
        onClick={() => onDispatch({ type: 'MORTGAGE_PROPERTY', playerId, tileIndex })}
        className="tabular-nums"
      >
        <span>
          {t.mortgage} (+{currencySymbol}
          {checks.mortgageVal})
        </span>
      </GameButton>
    );
  }
  return (
    <GameButton
      variant="sky"
      size="sm"
      data-testid={`unmortgage-tile-${tileIndex}`}
      disabled={!checks.unmortCheck.ok}
      title={translateRuleReason(checks.unmortCheck.reason, language)}
      onClick={() => onDispatch({ type: 'UNMORTGAGE_PROPERTY', playerId, tileIndex })}
      className="tabular-nums"
    >
      <span>
        {t.unmortgage} (−{currencySymbol}
        {checks.unmortgageCost})
      </span>
    </GameButton>
  );
}

/** Single deed row inside PropertyManagerModal showing building badges and tactile action buttons. */
export function PropertyManagerRow({
  tileIndex,
  own,
  gameState,
  board,
  playerId,
  language,
  isNotForSale,
  onFocusTile,
  onDispatch,
}: {
  tileIndex: number;
  own: PropertyOwnership;
  gameState: GameState;
  board: BoardConfig;
  playerId: string;
  language: Language;
  isNotForSale?: boolean;
  onFocusTile?: (tileIndex: number) => void;
  onDispatch: CommandDispatch;
}) {
  const t = useT(language);
  const tile = board.tiles[tileIndex]!;
  const checks = evaluatePropertyActions(gameState, board, playerId, tileIndex);
  const hintReason = getOwnerActionHint(own, tile, checks, language, true);
  const ribbonColor = tile.kind === 'street' ? COLOR_GROUP_HEX[tile.group] : '#64748b';

  return (
    <div className="game-panel-inset rounded-xl border border-amber-400/15 px-3.5 py-2.5 transition-colors hover:border-amber-400/35">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-8 w-2 shrink-0 rounded-full shadow-sm"
            style={{ backgroundColor: ribbonColor }}
          />
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              {onFocusTile ? (
                <button
                  type="button"
                  title={t.propLocateTile}
                  onClick={() => onFocusTile(tileIndex)}
                  className="inline-flex cursor-pointer items-center gap-1 text-left text-sm font-bold text-amber-50 hover:text-amber-300"
                >
                  <span>{tile.name[language]}</span>
                  <GameIcon name="map" className="h-3 w-3 text-amber-300/75" />
                </button>
              ) : (
                <span className="text-sm font-bold text-amber-50">{tile.name[language]}</span>
              )}
              {isNotForSale && (
                <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-px text-[10px] font-bold text-amber-200">
                  {t.tradeLockedNotForSaleBadge}
                </span>
              )}
            </div>
            <div className="mt-0.5">
              <PropertyStatusLabel own={own} t={t} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tile.kind === 'street' && (
            <PropertyStreetButtons
              tile={tile}
              tileIndex={tileIndex}
              houses={own.houses}
              playerId={playerId}
              checks={checks}
              currencySymbol={board.currencySymbol}
              language={language}
              onDispatch={onDispatch}
            />
          )}
          <PropertyMortgageButton
            mortgaged={own.mortgaged}
            tileIndex={tileIndex}
            playerId={playerId}
            checks={checks}
            currencySymbol={board.currencySymbol}
            language={language}
            onDispatch={onDispatch}
          />
          <GameButton
            variant={isNotForSale ? 'gold' : 'ghost'}
            size="sm"
            data-testid={`lock-tile-${tileIndex}`}
            title={isNotForSale ? t.tradeUnlockNotForSale : t.tradeToggleNotForSale}
            onClick={() =>
              onDispatch({
                type: 'UPDATE_TRADE_PREFERENCES',
                playerId,
                toggleNotForSaleTile: tileIndex,
              })
            }
          >
            <span>{isNotForSale ? t.tradeUnlockNotForSale : t.tradeToggleNotForSale}</span>
          </GameButton>
        </div>
      </div>

      {hintReason && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-300/90">
          <GameIcon name="help" className="h-3 w-3 text-amber-300" />
          <span>{hintReason}</span>
        </div>
      )}
    </div>
  );
}

/** Group-level bulk build/sell buttons rendered on Monopoly color-group headers. */
export function GroupBulkButtons({
  buildCount,
  buildCost,
  sellCount,
  sellRefund,
  group,
  currencySymbol,
  language,
  onBuildRound,
  onSellRound,
}: {
  buildCount: number;
  buildCost: number;
  sellCount: number;
  sellRefund: number;
  group: ColorGroup;
  currencySymbol: string;
  language: Language;
  onBuildRound: () => void;
  onSellRound: () => void;
}) {
  const t = useT(language);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {buildCount > 0 && (
        <GameButton
          variant="emerald"
          size="sm"
          data-testid={`build-group-${group}`}
          onClick={onBuildRound}
          className="px-2 py-0.5 text-[11px] tabular-nums"
        >
          {t.propBuildGroupRound} (−{formatMoney(buildCost, currencySymbol)})
        </GameButton>
      )}
      {sellCount > 0 && (
        <GameButton
          variant="gold"
          size="sm"
          data-testid={`sell-group-${group}`}
          onClick={onSellRound}
          className="px-2 py-0.5 text-[11px] tabular-nums"
        >
          {t.propSellGroupRound} (+{formatMoney(sellRefund, currencySymbol)})
        </GameButton>
      )}
    </div>
  );
}

function computeGroupBulkPlans(
  group: ColorGroup | undefined,
  gameState: GameState,
  board: BoardConfig,
  playerId: string,
) {
  if (!group) return null;
  const buildPlan = planBuildGroupRound(gameState, board, playerId, group);
  const sellPlan = planSellGroupRound(gameState, board, playerId, group);
  if (buildPlan.count === 0 && sellPlan.count === 0) return null;
  return { group, buildPlan, sellPlan };
}

function PropertyGroupHeader({
  grp,
  gameState,
  board,
  playerId,
  language,
  onRunBatch,
}: {
  grp: PropertyGroupSection;
  gameState: GameState;
  board: BoardConfig;
  playerId: string;
  language: Language;
  onRunBatch: (cmds: readonly import('@bil/engine').GameCommand[]) => void;
}) {
  const t = useT(language);
  const bulk = computeGroupBulkPlans(grp.group, gameState, board, playerId);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/20 bg-[#271d16] px-2.5 py-1.5 text-xs">
      <div className="flex items-center gap-2 font-bold text-amber-50">
        <span
          className="h-3.5 w-3.5 shrink-0 rounded-sm border border-amber-200/45 shadow-sm"
          style={{ backgroundColor: grp.colorHex }}
        />
        <span className="game-font-display tracking-wide">{grp.label}</span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
            grp.isMonopoly
              ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
              : 'bg-[#17110d] text-amber-200/80'
          }`}
        >
          {grp.isMonopoly && <GameIcon name="crown" className="h-3 w-3 text-amber-300" />}
          <span>{grp.isMonopoly ? t.monopolyBadge : `${grp.ownedCount}/${grp.totalCount}`}</span>
        </span>
      </div>
      {bulk && (
        <GroupBulkButtons
          group={bulk.group}
          buildCount={bulk.buildPlan.count}
          buildCost={bulk.buildPlan.totalAmount}
          sellCount={bulk.sellPlan.count}
          sellRefund={bulk.sellPlan.totalAmount}
          currencySymbol={board.currencySymbol}
          language={language}
          onBuildRound={() => onRunBatch(bulk.buildPlan.commands)}
          onSellRound={() => onRunBatch(bulk.sellPlan.commands)}
        />
      )}
    </div>
  );
}

/** Complete color-group / station / utility card section inside PropertyManagerModal. */
export function PropertyGroupSectionCard({
  grp,
  gameState,
  board,
  playerId,
  language,
  blockedTiles,
  onFocusTile,
  onDispatch,
  onRunBatch,
}: {
  grp: PropertyGroupSection;
  gameState: GameState;
  board: BoardConfig;
  playerId: string;
  language: Language;
  blockedTiles: ReadonlySet<number>;
  onFocusTile?: (tileIndex: number) => void;
  onDispatch: CommandDispatch;
  onRunBatch: (cmds: readonly import('@bil/engine').GameCommand[]) => void;
}) {
  return (
    <div className="space-y-2">
      <PropertyGroupHeader
        grp={grp}
        gameState={gameState}
        board={board}
        playerId={playerId}
        language={language}
        onRunBatch={onRunBatch}
      />

      {grp.entries.map(([idxStr, own]) => (
        <PropertyManagerRow
          key={idxStr}
          tileIndex={Number(idxStr)}
          own={own}
          gameState={gameState}
          board={board}
          playerId={playerId}
          language={language}
          isNotForSale={blockedTiles.has(Number(idxStr))}
          onFocusTile={onFocusTile}
          onDispatch={onDispatch}
        />
      ))}
    </div>
  );
}
