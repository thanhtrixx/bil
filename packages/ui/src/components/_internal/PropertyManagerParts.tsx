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
} from '@bil/engine';
import { type UI_COPY, useT } from '../../i18n/translations';
import { GameIcon } from '../../primitives';
import { GroupBulkButtons, PropertyManagerRow } from './PropertyManagerActions';
import type { CommandDispatch } from './propertyActions';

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
