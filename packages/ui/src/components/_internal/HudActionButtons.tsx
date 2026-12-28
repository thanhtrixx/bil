import type { GameCommand, Language } from '@bil/engine';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon, KeycapHint } from '../../primitives';
import type { CommandDispatch } from './propertyActions';

/** Sound effect identifier triggered by HUD action dock controls. */
export type HudUiSound = 'uiClick' | 'panelOpen';

/** Shared interaction callbacks passed from the HUD shell into the action dock and turn buttons. */
export interface ActionDockCallbacks {
  onDispatch: CommandDispatch;
  onOpenProps: () => void;
  onOpenTrade: () => void;
  onOpenDebtAssistant?: () => void;
  onCancelAutoEndTurn?: () => void;
  onHoverRollDice?: (hovering: boolean) => void;
  onRequestBankruptcy: () => void;
  onUiSound?: (id: HudUiSound) => void;
}

function JailActionButtons({
  actingPlayerId,
  legal,
  language,
  onDispatch,
  onUiSound,
}: {
  actingPlayerId: string;
  legal: ReadonlySet<GameCommand['type']>;
  language: Language;
  onDispatch: CommandDispatch;
  onUiSound?: (id: HudUiSound) => void;
}) {
  const t = useT(language);
  return (
    <>
      {legal.has('PAY_JAIL_FINE') && (
        <GameButton
          variant="gold"
          size="sm"
          onClick={() => {
            onUiSound?.('uiClick');
            onDispatch({ type: 'PAY_JAIL_FINE', playerId: actingPlayerId });
          }}
        >
          <GameIcon name="jail" className="h-3.5 w-3.5" />
          <span>{t.payJailFine}</span>
          {!legal.has('USE_JAIL_CARD') && <KeycapHint label="J" />}
        </GameButton>
      )}
      {legal.has('USE_JAIL_CARD') && (
        <GameButton
          variant="sky"
          size="sm"
          onClick={() => {
            onUiSound?.('uiClick');
            onDispatch({ type: 'USE_JAIL_CARD', playerId: actingPlayerId });
          }}
        >
          <GameIcon name="ticket" className="h-3.5 w-3.5" />
          <span>{t.useJailCard}</span>
          <KeycapHint label="J" />
        </GameButton>
      )}
    </>
  );
}

function EndTurnButtons({
  actingPlayerId,
  autoEndTurnSecondsLeft,
  language,
  onDispatch,
  onCancelAutoEndTurn,
  onUiSound,
}: {
  actingPlayerId: string;
  autoEndTurnSecondsLeft?: number | null;
  language: Language;
  onDispatch: CommandDispatch;
  onCancelAutoEndTurn?: () => void;
  onUiSound?: (id: HudUiSound) => void;
}) {
  const t = useT(language);
  return (
    <>
      <GameButton
        variant="sky"
        size="md"
        data-testid="end-turn-btn"
        onClick={() => {
          onUiSound?.('uiClick');
          onDispatch({ type: 'END_TURN', playerId: actingPlayerId });
        }}
      >
        <span>
          {t.endTurn}
          {autoEndTurnSecondsLeft ? ` (${autoEndTurnSecondsLeft}s)` : ' →'}
        </span>
        <KeycapHint label="Space" />
      </GameButton>
      {autoEndTurnSecondsLeft !== null &&
        autoEndTurnSecondsLeft !== undefined &&
        onCancelAutoEndTurn && (
          <GameButton variant="ghost" size="sm" onClick={onCancelAutoEndTurn}>
            {t.keepTurn}
          </GameButton>
        )}
    </>
  );
}

/** Primary turn command buttons (roll, jail, debt, manage properties, trade, end turn) bound to legal commands. */
export function TurnActionButtons({
  actingPlayerId,
  legal,
  canManageProps,
  buildableCount,
  autoEndTurnSecondsLeft,
  language,
  onDispatch,
  onOpenProps,
  onOpenTrade,
  onOpenDebtAssistant,
  onCancelAutoEndTurn,
  onHoverRollDice,
  onRequestBankruptcy,
  onUiSound,
}: ActionDockCallbacks & {
  actingPlayerId: string;
  legal: ReadonlySet<GameCommand['type']>;
  canManageProps: boolean;
  buildableCount: number;
  autoEndTurnSecondsLeft?: number | null;
  language: Language;
}) {
  const t = useT(language);

  const act = (sound: HudUiSound, fn: () => void) => () => {
    onUiSound?.(sound);
    fn();
  };

  return (
    <>
      {legal.has('ROLL_DICE') && (
        <GameButton
          variant="gold"
          size="lg"
          pulse
          data-testid="roll-dice-btn"
          onMouseEnter={() => onHoverRollDice?.(true)}
          onMouseLeave={() => onHoverRollDice?.(false)}
          onClick={act('uiClick', () => {
            onHoverRollDice?.(false);
            onDispatch({ type: 'ROLL_DICE', playerId: actingPlayerId });
          })}
        >
          <GameIcon name="dice" className="h-5 w-5" />
          <span>{t.rollDice}</span>
          <KeycapHint label="Space" />
        </GameButton>
      )}

      <JailActionButtons
        actingPlayerId={actingPlayerId}
        legal={legal}
        language={language}
        onDispatch={onDispatch}
        onUiSound={onUiSound}
      />

      {legal.has('SETTLE_DEBT') && (
        <GameButton
          variant="emerald"
          size="md"
          onClick={act('uiClick', () =>
            onDispatch({ type: 'SETTLE_DEBT', playerId: actingPlayerId }),
          )}
        >
          <GameIcon name="check" className="h-4 w-4" />
          <span>{t.settleDebt}</span>
          <KeycapHint label="Space" />
        </GameButton>
      )}

      {onOpenDebtAssistant && (
        <GameButton
          variant="gold"
          size="md"
          data-testid="debt-assistant-btn"
          onClick={act('panelOpen', onOpenDebtAssistant)}
        >
          <GameIcon name="sparkle" className="h-4 w-4" />
          <span>{t.debtOpenAssistant}</span>
        </GameButton>
      )}

      {legal.has('DECLARE_BANKRUPTCY') && (
        <GameButton variant="rose" size="md" onClick={act('panelOpen', onRequestBankruptcy)}>
          {t.declareBankruptcy}
        </GameButton>
      )}

      {canManageProps && (
        <GameButton
          variant="wood"
          size="md"
          data-testid="manage-props-btn"
          onClick={act('panelOpen', onOpenProps)}
          className="relative"
        >
          <GameIcon name="house" className="h-4 w-4 text-amber-300" />
          <span>{t.manageProps}</span>
          <KeycapHint label="P" />
          {buildableCount > 0 && (
            <span
              role="img"
              aria-label={`${t.buildHouse}: ${buildableCount}`}
              className="absolute -top-1.5 -right-1.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] leading-none font-extrabold text-[#052e16] tabular-nums shadow-[0_0_8px_rgba(52,211,153,0.75)] ring-2 ring-[#1c1511]"
            >
              {buildableCount}
            </span>
          )}
        </GameButton>
      )}

      {legal.has('PROPOSE_TRADE') && (
        <GameButton
          variant="wood"
          size="md"
          data-testid="trade-btn"
          onClick={act('panelOpen', onOpenTrade)}
        >
          <GameIcon name="trade" className="h-4 w-4 text-sky-300" />
          <span>{t.trade}</span>
          <KeycapHint label="T" />
        </GameButton>
      )}

      {legal.has('END_TURN') && (
        <EndTurnButtons
          actingPlayerId={actingPlayerId}
          autoEndTurnSecondsLeft={autoEndTurnSecondsLeft}
          language={language}
          onDispatch={onDispatch}
          onCancelAutoEndTurn={onCancelAutoEndTurn}
          onUiSound={onUiSound}
        />
      )}
    </>
  );
}
