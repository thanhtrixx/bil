import {
  type BoardConfig,
  COLOR_GROUP_HEX,
  COLOR_GROUPS,
  calculateNetWorth,
  type GameState,
  getBoardConfig,
  getGroupTiles,
  getUpcomingRentRisk,
  hasMonopoly,
  type Language,
  type PlayerState,
} from '@bil/engine';
import { type AnimationSpeed, formatMoney } from '@bil/shared';
import type { ReactNode } from 'react';
import { useT } from '../../i18n/translations';
import { GameIcon, TokenIcon } from '../../primitives';
import { AnimatedNumber } from '../AnimatedNumber';

type HudUiSound = 'uiClick' | 'panelOpen';

function getPlaqueStateClass(bankrupt: boolean, isTurn: boolean): string {
  if (bankrupt) {
    return 'border-stone-700/60 opacity-45 grayscale';
  }
  if (isTurn) {
    return '-translate-y-0.5 border-amber-400/90 ring-1 ring-amber-300/60 shadow-lg shadow-amber-500/20';
  }
  return 'border-amber-200/25 hover:border-amber-300/60';
}

function PlayerMedallion({ player }: { player: PlayerState }) {
  return (
    <span
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-100/60 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.5)]"
      style={{
        background: `radial-gradient(circle at 32% 28%, ${player.color} 0%, ${player.color}cc 64%, #1a120d 100%)`,
      }}
    >
      <TokenIcon
        token={player.token}
        className="h-3.5 w-3.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]"
      />
    </span>
  );
}

function PlayerGroupPips({
  gameState,
  board,
  playerId,
  language,
}: {
  gameState: GameState;
  board: BoardConfig;
  playerId: string;
  language: Language;
}) {
  const t = useT(language);

  const ownedGroups = COLOR_GROUPS.filter((group) =>
    getGroupTiles(board, group).some(
      (tile) => gameState.properties[tile.index]?.ownerId === playerId,
    ),
  );

  if (ownedGroups.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-0.5">
      {ownedGroups.map((group) => {
        const monopoly = hasMonopoly(gameState, board, playerId, group);
        const pipStyle = monopoly
          ? 'opacity-100 ring-1 ring-amber-300/90 shadow-[0_0_5px_rgba(251,191,36,0.55)]'
          : 'opacity-45';
        return (
          <span
            key={group}
            title={t.colorGroupNames[group]}
            className={`h-1.5 w-3 rounded-[2px] ${pipStyle}`}
            style={{ backgroundColor: COLOR_GROUP_HEX[group] }}
          />
        );
      })}
    </div>
  );
}

function PlayerPlaque({
  player,
  isTurn,
  gameState,
  board,
  language,
  onSelect,
}: {
  player: PlayerState;
  isTurn: boolean;
  gameState: GameState;
  board: BoardConfig;
  language: Language;
  onSelect: () => void;
}) {
  const t = useT(language);
  const ownedCount = Object.values(gameState.properties).filter(
    (o) => o.ownerId === player.id,
  ).length;
  const netWorth = calculateNetWorth(gameState, player.id);
  const rentRisk = !player.isBot
    ? getUpcomingRentRisk(gameState, board, player.id)
    : { maxRent: 0, worstTileIndex: null, worstSteps: 0 };
  const hasHighRisk =
    !player.bankrupt &&
    !player.inJail &&
    rentRisk.maxRent > player.cash &&
    rentRisk.worstTileIndex !== null;

  return (
    <button
      type="button"
      data-testid={`player-card-${player.id}`}
      onClick={onSelect}
      className={`game-panel relative flex min-w-[138px] shrink-0 cursor-pointer flex-col rounded-xl px-2.5 py-1.5 text-left transition duration-150 ${getPlaqueStateClass(player.bankrupt, isTurn)}`}
    >
      {isTurn && (
        <span className="game-font-display pointer-events-none absolute -top-2 right-2 inline-flex items-center gap-0.5 rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-300 to-amber-500 px-1.5 py-px text-[9px] leading-tight font-extrabold tracking-wider text-[#231506] shadow">
          <GameIcon name="crown" className="h-2.5 w-2.5" />
          {t.activeTurnTag}
        </span>
      )}

      <div className="flex w-full items-center justify-between gap-1.5">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-amber-50">
          <PlayerMedallion player={player} />
          <span className="truncate">{player.name}</span>
        </span>
        {player.inJail && (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-orange-400/50 bg-orange-950/80 px-1 py-px text-[9px] font-bold text-orange-200">
            <GameIcon name="jail" className="h-2.5 w-2.5" />
            {t.inJailBadge}
          </span>
        )}
      </div>

      <div className="mt-1 flex w-full items-baseline justify-between gap-2">
        <AnimatedNumber
          value={player.cash}
          prefix={board.currencySymbol}
          className="game-font-display text-sm font-extrabold text-emerald-300"
        />
        <span className="text-[10px] font-medium text-amber-200/65 tabular-nums">
          {ownedCount} {t.propertiesCount}
        </span>
      </div>

      <div className="mt-0.5 flex w-full items-center justify-between text-[10px] text-amber-100/60">
        <span>{t.netWorth}</span>
        <span className="font-semibold text-amber-200 tabular-nums">
          {formatMoney(netWorth, board.currencySymbol)}
        </span>
      </div>

      {hasHighRisk && (
        <div
          title={`${t.lowCashRiskHint}: ${formatMoney(rentRisk.maxRent, board.currencySymbol)}`}
          className="mt-1 rounded border border-rose-400/45 bg-rose-950/65 px-1.5 py-px text-[9px] font-bold text-rose-200 tabular-nums"
        >
          ⚠ {formatMoney(rentRisk.maxRent, board.currencySymbol)}
        </div>
      )}

      <PlayerGroupPips
        gameState={gameState}
        board={board}
        playerId={player.id}
        language={language}
      />
    </button>
  );
}

/** Top-left player plaque strip and optional Free Parking jackpot counter. */
export function HudPlayerRoster({
  gameState,
  language,
  onSelectPlayer,
  onUiSound,
}: {
  gameState: GameState;
  language: Language;
  onSelectPlayer: (playerId: string) => void;
  onUiSound?: (id: HudUiSound) => void;
}) {
  const t = useT(language);
  const board = getBoardConfig(gameState.mapId);
  const showJackpot = gameState.houseRules.freeParkingJackpot && gameState.freeParkingPool > 0;

  return (
    <div className="pointer-events-auto flex max-w-full gap-1.5 overflow-x-auto pt-2 pb-1">
      {gameState.players.map((p, idx) => (
        <PlayerPlaque
          key={p.id}
          player={p}
          isTurn={idx === gameState.activePlayerIndex && gameState.phase !== 'GAME_OVER'}
          gameState={gameState}
          board={board}
          language={language}
          onSelect={() => {
            onUiSound?.('panelOpen');
            onSelectPlayer(p.id);
          }}
        />
      ))}

      {showJackpot && (
        <div className="game-panel flex shrink-0 flex-col justify-center rounded-xl border-emerald-400/65 bg-gradient-to-b from-emerald-900/90 to-emerald-950/94 px-3 py-1.5 shadow-lg shadow-emerald-950/50">
          <span className="flex items-center gap-1 text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
            <GameIcon name="bank" className="h-3 w-3" />
            {t.freeParkingJackpotBadge}
          </span>
          <span className="game-font-display text-sm font-extrabold text-amber-100 tabular-nums">
            {formatMoney(gameState.freeParkingPool, board.currencySymbol)}
          </span>
        </div>
      )}
    </div>
  );
}

const SPEED_LABELS: Record<AnimationSpeed, string> = {
  normal: '1x',
  fast: '2x',
  instant: '∞',
};

function ToolbarButton({
  testId,
  title,
  ariaLabel,
  className = '',
  onClick,
  children,
}: {
  testId?: string;
  title?: string;
  ariaLabel?: string;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      title={title}
      aria-label={ariaLabel}
      onClick={onClick}
      className={`game-btn game-btn-ghost h-7 min-w-[1.65rem] rounded-lg border-b-2 px-1.5 py-0 text-[11px] sm:h-8 sm:min-w-[2rem] sm:px-2 sm:text-xs ${className}`.trim()}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-0 h-4 w-px shrink-0 bg-amber-300/20 sm:mx-0.5" />;
}

/** Compact single-row brass-trimmed tabletop icon toolbar for camera, audio, saves, and modals. */
export function HudToolbar({
  board,
  turnNumber,
  language,
  muted,
  speed,
  showDiceRangePreview = false,
  onToggleDiceRangePreview,
  onRequestConcede,
  onCycleCamera,
  onCycleSpeed,
  onToggleMute,
  onToggleLanguage,
  onQuickSave,
  onOpenSaveLoad,
  onOpenSettings,
  onOpenLog,
  onOpenRules,
  onRequestBackToLobby,
  onUiSound,
}: {
  board: BoardConfig;
  turnNumber: number;
  language: Language;
  muted: boolean;
  speed: AnimationSpeed;
  showDiceRangePreview?: boolean;
  onToggleDiceRangePreview?: () => void;
  onRequestConcede?: () => void;
  onCycleCamera: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onToggleLanguage: () => void;
  onQuickSave?: () => void;
  onOpenSaveLoad?: () => void;
  onOpenSettings?: () => void;
  onOpenLog: () => void;
  onOpenRules: () => void;
  onRequestBackToLobby: () => void;
  onUiSound?: (id: HudUiSound) => void;
}) {
  const t = useT(language);
  const speedText = SPEED_LABELS[speed];
  const soundTitle = muted ? t.soundOff : t.soundOn;

  const fire = (sound: HudUiSound, fn: () => void) => () => {
    onUiSound?.(sound);
    fn();
  };

  return (
    <div className="game-panel pointer-events-auto flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-2xl px-1.5 py-1 text-xs sm:gap-1 sm:px-2 sm:py-1.5">
      <span className="game-font-display hidden shrink-0 items-center gap-1.5 px-2 text-xs font-bold whitespace-nowrap text-amber-300 xl:inline-flex">
        <GameIcon name="map" className="h-3.5 w-3.5 text-amber-300/85" />
        <span>
          {board.name[language]} • {t.turn} {turnNumber}
        </span>
      </span>

      <ToolbarButton title={t.camera} ariaLabel={t.camera} onClick={fire('uiClick', onCycleCamera)}>
        <GameIcon name="camera" className="h-3.5 w-3.5" />
      </ToolbarButton>

      <ToolbarButton
        title={t.speed}
        ariaLabel={`${t.speed}: ${speedText}`}
        onClick={fire('uiClick', onCycleSpeed)}
        className="gap-1 tabular-nums"
      >
        <GameIcon name="speed" className="h-3.5 w-3.5" />
        <span className="font-bold">{speedText}</span>
      </ToolbarButton>

      <ToolbarButton
        title={soundTitle}
        ariaLabel={soundTitle}
        onClick={fire('uiClick', onToggleMute)}
      >
        <GameIcon
          name={muted ? 'soundOff' : 'soundOn'}
          className={`h-3.5 w-3.5 ${muted ? 'text-rose-300' : 'text-emerald-300'}`}
        />
      </ToolbarButton>

      <ToolbarButton
        testId="toggle-lang-btn"
        title={t.language}
        onClick={fire('uiClick', onToggleLanguage)}
        className="font-extrabold text-amber-300 uppercase"
      >
        {language}
      </ToolbarButton>

      <ToolbarDivider />

      {onQuickSave && (
        <ToolbarButton
          testId="quick-save-btn"
          title={t.quickSave}
          ariaLabel={t.quickSave}
          onClick={fire('uiClick', onQuickSave)}
          className="text-emerald-300"
        >
          <GameIcon name="save" className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}

      {onOpenSaveLoad && (
        <ToolbarButton
          testId="open-saveload-btn"
          title={t.saveLoadBtn}
          ariaLabel={t.saveLoadBtn}
          onClick={fire('panelOpen', onOpenSaveLoad)}
        >
          <GameIcon name="folder" className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}

      {onOpenSettings && (
        <ToolbarButton
          testId="open-settings-btn"
          title={t.settingsTitle}
          ariaLabel={t.settingsTitle}
          onClick={fire('panelOpen', onOpenSettings)}
        >
          <GameIcon name="settings" className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}

      <ToolbarButton
        testId="open-log-btn"
        title={t.activityLogTitle}
        ariaLabel={t.activityLogTitle}
        onClick={fire('panelOpen', onOpenLog)}
      >
        <GameIcon name="scroll" className="h-3.5 w-3.5" />
      </ToolbarButton>

      <ToolbarButton
        title={t.rules}
        onClick={fire('panelOpen', onOpenRules)}
        className="font-extrabold"
      >
        ?
      </ToolbarButton>

      {onToggleDiceRangePreview && (
        <ToolbarButton
          testId="toggle-dice-preview-btn"
          title={t.dicePreviewToggle}
          ariaLabel={t.dicePreviewToggle}
          onClick={fire('uiClick', onToggleDiceRangePreview)}
          className={showDiceRangePreview ? 'text-amber-300 ring-1 ring-amber-400/50' : ''}
        >
          <GameIcon name="dice" className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}

      {onRequestConcede && (
        <ToolbarButton
          testId="concede-btn"
          title={t.concedeBtn}
          ariaLabel={t.concedeBtn}
          onClick={fire('panelOpen', onRequestConcede)}
          className="text-rose-300/85 hover:text-rose-200"
        >
          <GameIcon name="close" className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}

      <ToolbarDivider />

      <ToolbarButton
        testId="back-lobby-btn"
        title={t.backToLobby}
        ariaLabel={t.backToLobby}
        onClick={fire('panelOpen', onRequestBackToLobby)}
        className="hover:text-rose-200"
      >
        <GameIcon name="home" className="h-3.5 w-3.5" />
      </ToolbarButton>
    </div>
  );
}
