import {
  canDealerReveal,
  canPlayerStand,
  XI_DACH_MAX_HAND_SIZE,
  type XiDachHandEvaluation,
  type XiDachPlayerView,
} from '@bil/game-xi-dach';
import { ChipAmountPicker, GameButton } from '@bil/ui';
import { XI_DACH_CHIP_AMOUNTS, type XiDachCopy } from './xiDachView';

/** Shared gameplay command callbacks for Xì Dách Tết tables and action bars. */
export interface XiDachActionHandlers {
  onPlaceBet: (amount: number) => void;
  onClearBets: () => void;
  onLockBet: () => void;
  onHit: () => void;
  onStand: () => void;
  onRevealAll: () => void;
  onNextRound: () => void;
}

/** Props for the phase-aware Xì Dách Tết action bar footer. */
export interface XiDachActionBarProps extends XiDachActionHandlers {
  t: XiDachCopy;
  phase: XiDachPlayerView['phase'];
  isSpectator: boolean;
  isDealer: boolean;
  isPendingBet: boolean;
  isMyTurn: boolean;
  selectedChip: number;
  myBalance: number;
  myBet: number;
  myEval: XiDachHandEvaluation | null;
  onSelectChip: (amount: number) => void;
}

function XiDachBettingControls({
  t,
  selectedChip,
  myBalance,
  myBet,
  isPending,
  onSelectChip,
  onPlaceBet,
  onClearBets,
  onLockBet,
}: {
  t: XiDachCopy;
  selectedChip: number;
  myBalance: number;
  myBet: number;
  isPending: boolean;
  onSelectChip: (amount: number) => void;
  onPlaceBet: (amount: number) => void;
  onClearBets: () => void;
  onLockBet: () => void;
}) {
  const wager = myBalance > 0 && myBalance < XI_DACH_CHIP_AMOUNTS[0] ? myBalance : selectedChip;
  const canBet = isPending && myBalance > 0 && wager <= myBalance;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <ChipAmountPicker
        amounts={XI_DACH_CHIP_AMOUNTS}
        selectedAmount={selectedChip}
        maxAmount={myBalance}
        disabled={!isPending}
        ariaLabel={t.xiDachPhaseBetting}
        onSelect={onSelectChip}
      />
      <div className="flex flex-wrap items-center gap-2">
        <GameButton
          variant="gold"
          size="md"
          data-testid="xi-dach-bet-btn"
          disabled={!canBet}
          onClick={() => onPlaceBet(wager)}
        >
          + {wager} {t.xiDachChipsUnit}
        </GameButton>
        <GameButton
          variant="wood"
          size="md"
          data-testid="xi-dach-clear-btn"
          disabled={!isPending || myBet <= 0}
          onClick={onClearBets}
        >
          {t.xiDachClearBets}
        </GameButton>
        <GameButton
          variant="emerald"
          size="md"
          data-testid="xi-dach-lock-btn"
          disabled={!isPending}
          onClick={onLockBet}
        >
          {t.xiDachLockBet} ({myBet})
        </GameButton>
      </div>
    </div>
  );
}

function XiDachTurnButtons({
  hitDisabled,
  finishDisabled,
  hitLabel,
  finishLabel,
  finishTestId,
  onHit,
  onFinish,
}: {
  hitDisabled: boolean;
  finishDisabled: boolean;
  hitLabel: string;
  finishLabel: string;
  finishTestId: string;
  onHit: () => void;
  onFinish: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <GameButton
        variant="gold"
        size="lg"
        data-testid="xi-dach-hit-btn"
        disabled={hitDisabled}
        onClick={onHit}
      >
        {hitLabel}
      </GameButton>
      <GameButton
        variant="emerald"
        size="lg"
        data-testid={finishTestId}
        disabled={finishDisabled}
        onClick={onFinish}
      >
        {finishLabel}
      </GameButton>
    </div>
  );
}

/** Render phase-specific betting, hit/stand, dealer reveal, or next-round controls. */
export function XiDachActionBar(props: XiDachActionBarProps) {
  const { t, phase, isSpectator, myEval } = props;
  if (isSpectator) return null;

  const canHit = Boolean(
    myEval &&
      myEval.cardCount < XI_DACH_MAX_HAND_SIZE &&
      !myEval.isSpecial &&
      myEval.rank !== 'bust',
  );

  let content: React.ReactNode = null;
  if (phase === 'BETTING') {
    content = (
      <XiDachBettingControls
        t={t}
        selectedChip={props.selectedChip}
        myBalance={props.myBalance}
        myBet={props.myBet}
        isPending={props.isPendingBet}
        onSelectChip={props.onSelectChip}
        onPlaceBet={props.onPlaceBet}
        onClearBets={props.onClearBets}
        onLockBet={props.onLockBet}
      />
    );
  } else if (phase === 'PLAYER_TURNS' && props.isMyTurn && myEval) {
    content = (
      <XiDachTurnButtons
        hitDisabled={!canHit}
        finishDisabled={!canPlayerStand(myEval)}
        hitLabel={t.xiDachHit}
        finishLabel={t.xiDachStand}
        finishTestId="xi-dach-stand-btn"
        onHit={props.onHit}
        onFinish={props.onStand}
      />
    );
  } else if (phase === 'DEALER_TURN' && props.isDealer && myEval) {
    content = (
      <XiDachTurnButtons
        hitDisabled={!canHit}
        finishDisabled={!canDealerReveal(myEval)}
        hitLabel={t.xiDachHit}
        finishLabel={t.xiDachRevealAll}
        finishTestId="xi-dach-reveal-btn"
        onHit={props.onHit}
        onFinish={props.onRevealAll}
      />
    );
  } else if (phase === 'REVEALED') {
    content = (
      <div className="flex justify-center">
        <GameButton
          variant="gold"
          size="lg"
          data-testid="xi-dach-next-round-btn"
          onClick={props.onNextRound}
        >
          {t.xiDachNextRound}
        </GameButton>
      </div>
    );
  }

  return (
    <footer className="rounded-2xl border border-amber-300/30 bg-stone-950/60 p-3.5">
      {content}
    </footer>
  );
}
