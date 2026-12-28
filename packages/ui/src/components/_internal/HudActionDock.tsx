import {
  type GameCommand,
  type GameState,
  getBoardConfig,
  type Language,
  type PlayerState,
  type TileConfig,
} from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, KeycapHint, PlayerMedallion, TitleDeedCard } from '../../primitives';
import type { BotChatterBubble } from '../../types';
import { DeedRentPreview } from './DeedRentPreview';
import { type ActionDockCallbacks, type HudUiSound, TurnActionButtons } from './HudActionButtons';
import type { CommandDispatch } from './propertyActions';

const DIE_PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[12, 12]],
  2: [
    [7, 7],
    [17, 17],
  ],
  3: [
    [7, 7],
    [12, 12],
    [17, 17],
  ],
  4: [
    [7, 7],
    [17, 7],
    [7, 17],
    [17, 17],
  ],
  5: [
    [7, 7],
    [17, 7],
    [12, 12],
    [7, 17],
    [17, 17],
  ],
  6: [
    [7, 6.5],
    [17, 6.5],
    [7, 12],
    [17, 12],
    [7, 17.5],
    [17, 17.5],
  ],
};

function MiniDieFace({ value }: { value: number }) {
  const pips = DIE_PIPS[value] ?? [];
  const pipColor = value === 1 ? '#b91c1c' : '#1f1914';

  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-700/30 bg-[#fbf5e6] text-[#1f1914] shadow-[inset_0_-2px_3px_rgba(120,85,40,0.22),0_2px_4px_rgba(0,0,0,0.38)]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        {pips.map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.2" fill={pipColor} />
        ))}
      </svg>
    </span>
  );
}

function BuyDeedOfferCard({
  currentTile,
  actingPlayerId,
  legal,
  currencySymbol,
  language,
  onDispatch,
  onUiSound,
}: {
  currentTile: TileConfig;
  actingPlayerId: string;
  legal: ReadonlySet<GameCommand['type']>;
  currencySymbol: string;
  language: Language;
  onDispatch: CommandDispatch;
  onUiSound?: (id: HudUiSound) => void;
}) {
  const t = useT(language);
  const canBuy = legal.has('BUY_PROPERTY');
  const priceText = 'price' in currentTile ? formatMoney(currentTile.price, currencySymbol) : null;

  return (
    <div className="animate-fade-slide-down w-[min(92dvw,19.5rem)]">
      <TitleDeedCard
        tile={currentTile}
        compact
        eyebrow={t.deedBannerTitle}
        title={currentTile.name[language]}
        priceBadge={
          priceText ? (
            <span className="game-font-display rounded-full border border-amber-200/70 bg-[#231b15]/80 px-2.5 py-0.5 text-xs font-extrabold text-amber-200 tabular-nums shadow">
              {priceText}
            </span>
          ) : undefined
        }
      >
        <DeedRentPreview
          tile={currentTile}
          currencySymbol={currencySymbol}
          language={language}
          variant="summary"
        />

        <div className="mt-2.5 flex items-center gap-2">
          <GameButton
            variant="emerald"
            size="md"
            data-testid="buy-property-btn"
            disabled={!canBuy}
            title={canBuy ? undefined : t.insufficientCashBuy}
            onClick={() => {
              onUiSound?.('uiClick');
              onDispatch({ type: 'BUY_PROPERTY', playerId: actingPlayerId });
            }}
            className="flex-1 whitespace-nowrap"
          >
            <GameIcon name="check" className="h-4 w-4" />
            <span>{t.buyProperty}</span>
            <KeycapHint label="B" />
          </GameButton>

          {legal.has('DECLINE_PROPERTY') && (
            <GameButton
              variant="wood"
              size="md"
              data-testid="auction-property-btn"
              onClick={() => {
                onUiSound?.('uiClick');
                onDispatch({ type: 'DECLINE_PROPERTY', playerId: actingPlayerId });
              }}
              className="whitespace-nowrap"
            >
              <GameIcon name="gavel" className="h-4 w-4 text-amber-300" />
              <span>{t.auctionProperty}</span>
              <KeycapHint label="A" />
            </GameButton>
          )}
        </div>
      </TitleDeedCard>
    </div>
  );
}

function BotChatterNotice({
  botChatter,
  players,
}: {
  botChatter: BotChatterBubble;
  players: readonly PlayerState[];
}) {
  if (!botChatter) return null;
  const chatterPlayer = players.find((p) => p.id === botChatter.playerId);
  if (!chatterPlayer) return null;

  return (
    <div className="game-panel animate-fade-slide-down flex max-w-md items-center gap-2 rounded-2xl px-3 py-1.5 text-xs text-amber-50">
      <PlayerMedallion player={chatterPlayer} size="sm" className="border-amber-100/55 shadow" />
      <span className="game-font-display font-bold text-amber-300">{chatterPlayer.name}:</span>
      <span className="text-amber-100/90 italic">“{botChatter.text}”</span>
    </div>
  );
}

function ActiveActionBar(
  props: ActionDockCallbacks & {
    gameState: GameState;
    language: Language;
    actingPlayer: PlayerState;
    canHumanAct: boolean;
    waitingLabel?: string;
    canManageProps: boolean;
    buildableCount: number;
    autoEndTurnSecondsLeft?: number | null;
    legal: ReadonlySet<GameCommand['type']>;
  },
) {
  const {
    gameState,
    language,
    actingPlayer,
    canHumanAct,
    waitingLabel,
    canManageProps,
    buildableCount,
    autoEndTurnSecondsLeft,
    legal,
    ...callbacks
  } = props;
  const t = useT(language);
  const isWaiting = !canHumanAct && gameState.phase !== 'GAME_OVER';
  const fallbackWait = actingPlayer.isBot
    ? `${t.botThinking} (${actingPlayer.name})`
    : (waitingLabel ?? '...');

  return (
    <div className="game-panel flex flex-wrap items-center justify-center gap-2 rounded-2xl px-3.5 py-2.5">
      {gameState.lastDice && (
        <div
          role="img"
          aria-label={`${gameState.lastDice[0]} + ${gameState.lastDice[1]}`}
          className="game-panel-inset mr-1 flex items-center gap-1 rounded-xl px-1.5 py-1"
        >
          <MiniDieFace value={gameState.lastDice[0]} />
          <MiniDieFace value={gameState.lastDice[1]} />
        </div>
      )}

      {isWaiting ? (
        <span className="game-font-display px-3 py-1.5 text-xs font-semibold text-amber-100/80">
          {fallbackWait}
        </span>
      ) : (
        <TurnActionButtons
          actingPlayerId={actingPlayer.id}
          legal={legal}
          canManageProps={canManageProps}
          buildableCount={buildableCount}
          autoEndTurnSecondsLeft={autoEndTurnSecondsLeft}
          language={language}
          {...callbacks}
        />
      )}
    </div>
  );
}

function DebtAlertBanner({
  debtAmount,
  actingCash,
  currencySymbol,
  language,
}: {
  debtAmount: number;
  actingCash: number;
  currencySymbol: string;
  language: Language;
}) {
  const t = useT(language);
  const debtShortfall = Math.max(0, debtAmount - actingCash);
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-rose-400/75 bg-gradient-to-r from-rose-950/92 via-[#4a121b]/94 to-rose-950/92 px-4 py-2 text-center text-xs font-semibold text-rose-100 shadow-lg">
      <span>
        {t.inDebtWarning} ({t.debtOwed}:{' '}
        <strong className="tabular-nums">{formatMoney(debtAmount, currencySymbol)}</strong>
        {debtShortfall > 0
          ? ` · ${t.debtShortfall}: ${formatMoney(debtShortfall, currencySymbol)}`
          : ` · ${t.debtReadyToSettle}`}
        )
      </span>
    </div>
  );
}

/** Bottom-center sculpted tabletop action console, dice tray, and parchment buy deed offer. */
export function HudActionDock(
  props: ActionDockCallbacks & {
    gameState: GameState;
    language: Language;
    botChatter: BotChatterBubble;
    actingPlayer: PlayerState;
    currentTile: TileConfig | undefined;
    canHumanAct: boolean;
    waitingLabel?: string;
    canManageProps: boolean;
    buildableCount: number;
    autoEndTurnSecondsLeft?: number | null;
    legal: ReadonlySet<GameCommand['type']>;
    viewBoardOnGameOver: boolean;
    onShowGameOverSummary: () => void;
    onBackToLobby: () => void;
  },
) {
  const {
    gameState,
    language,
    botChatter,
    actingPlayer,
    currentTile,
    canHumanAct,
    waitingLabel,
    canManageProps,
    buildableCount,
    autoEndTurnSecondsLeft,
    legal,
    viewBoardOnGameOver,
    onShowGameOverSummary,
    onBackToLobby,
    ...callbacks
  } = props;
  const t = useT(language);
  const board = getBoardConfig(gameState.mapId);
  const showGameOverBar = gameState.phase === 'GAME_OVER' && viewBoardOnGameOver;
  const showBuyDeedCard =
    canHumanAct && gameState.phase === 'AWAITING_BUY_DECISION' && currentTile !== undefined;
  const debt = gameState.phase === 'DEBT_RESOLUTION' ? gameState.pendingDebt : null;

  return (
    <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col items-center gap-2">
      <BotChatterNotice botChatter={botChatter} players={gameState.players} />

      {showBuyDeedCard && (
        <BuyDeedOfferCard
          currentTile={currentTile}
          actingPlayerId={actingPlayer.id}
          legal={legal}
          currencySymbol={board.currencySymbol}
          language={language}
          onDispatch={callbacks.onDispatch}
          onUiSound={callbacks.onUiSound}
        />
      )}

      {debt && (
        <DebtAlertBanner
          debtAmount={debt.amount}
          actingCash={actingPlayer.cash}
          currencySymbol={board.currencySymbol}
          language={language}
        />
      )}

      {showGameOverBar ? (
        <div className="game-panel flex items-center gap-2 rounded-2xl border-amber-400/70 px-4 py-2.5">
          <GameButton
            variant="gold"
            size="md"
            onClick={() => {
              callbacks.onUiSound?.('panelOpen');
              onShowGameOverSummary();
            }}
          >
            <GameIcon name="trophy" className="h-4 w-4" />
            <span>{t.backToSummary}</span>
          </GameButton>
          <GameButton
            variant="wood"
            size="md"
            onClick={() => {
              callbacks.onUiSound?.('uiClick');
              onBackToLobby();
            }}
          >
            {t.playAgain}
          </GameButton>
        </div>
      ) : (
        <ActiveActionBar
          gameState={gameState}
          language={language}
          actingPlayer={actingPlayer}
          canHumanAct={canHumanAct}
          waitingLabel={waitingLabel}
          canManageProps={canManageProps}
          buildableCount={buildableCount}
          autoEndTurnSecondsLeft={autoEndTurnSecondsLeft}
          legal={legal}
          {...callbacks}
          onOpenDebtAssistant={debt && canHumanAct ? callbacks.onOpenDebtAssistant : undefined}
        />
      )}
    </div>
  );
}
