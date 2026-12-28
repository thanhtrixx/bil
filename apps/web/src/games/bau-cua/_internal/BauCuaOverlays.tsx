import {
  BAU_CUA_MASCOTS,
  type BauCuaDiceRoll,
  type BauCuaMascot,
  type BauCuaPlayerView,
} from '@bil/game-bau-cua';
import { BauCuaMascotArt } from '@bil/ui';
import {
  BAU_CUA_MASCOT_VISUALS,
  type BauCuaCopyDict,
  countDieMatches,
  formatSignedChips,
  getBauCuaMascotLabel,
  sumPlayerMascotBet,
} from './bauCuaView';

function CompactDieChip({ die, t }: { die: BauCuaMascot; t: BauCuaCopyDict }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-amber-300/70 bg-amber-50/95 px-2 py-1 text-red-950 shadow-sm">
      <BauCuaMascotArt kind={die} className="h-6 w-6 shrink-0" />
      <span className="text-[11px] font-black uppercase tracking-wide">
        {getBauCuaMascotLabel(die, t)}
      </span>
    </div>
  );
}

function DicePayoutSummary({
  t,
  payout,
  delta,
}: {
  t: BauCuaCopyDict;
  payout: number;
  delta: number;
}) {
  const deltaTone = delta > 0 ? 'text-emerald-300' : delta < 0 ? 'text-rose-300' : 'text-amber-200';
  return (
    <p className="text-[11px] font-bold text-amber-100/90 tabular-nums">
      {t.bauCuaPayoutLabel}:{' '}
      <span className="font-black text-amber-300">
        +{payout} {t.bauCuaChipsUnit}
      </span>{' '}
      <span className={`font-black ${deltaTone}`}>({formatSignedChips(delta)})</span>
    </p>
  );
}

function RevealedDiceContent({
  dice,
  t,
  localPlayerId,
  myPayout,
  myDelta,
}: {
  dice: BauCuaDiceRoll;
  t: BauCuaCopyDict;
  localPlayerId: string | null;
  myPayout: number;
  myDelta: number;
}) {
  return (
    <>
      <div className="space-y-0.5">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200/80">
          {t.bauCuaResultLabel}
        </p>
        {localPlayerId && <DicePayoutSummary t={t} payout={myPayout} delta={myDelta} />}
      </div>
      <div className="flex items-center gap-1.5">
        <CompactDieChip die={dice[0]} t={t} />
        <CompactDieChip die={dice[1]} t={t} />
        <CompactDieChip die={dice[2]} t={t} />
      </div>
    </>
  );
}

/** Compact floating status ribbon over the 3D stage showing peek hint + shake control or revealed dice summary. */
export function BauCuaDiceTray({
  t,
  view,
  localPlayerId,
  onShake,
}: {
  t: BauCuaCopyDict;
  view: BauCuaPlayerView;
  localPlayerId: string | null;
  onShake?: () => void;
}) {
  const myPayout = localPlayerId ? (view.lastPayouts[localPlayerId] ?? 0) : 0;
  const myDelta = localPlayerId ? (view.lastDeltas[localPlayerId] ?? 0) : 0;
  const showResult = view.phase !== 'BETTING' && view.lastDice !== null;

  return (
    <section
      data-testid="bau-cua-dice-tray"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-300/45 bg-stone-950/70 px-2.5 py-1 shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-md sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-1.5"
    >
      {showResult && view.lastDice ? (
        <RevealedDiceContent
          dice={view.lastDice}
          t={t}
          localPlayerId={localPlayerId}
          myPayout={myPayout}
          myDelta={myDelta}
        />
      ) : (
        <>
          <span className="text-[11px] font-bold text-amber-100/90 sm:text-xs">
            {t.bauCuaPeekHint}
          </span>
          {onShake && (
            <button
              type="button"
              data-testid="bau-cua-shake-btn"
              onClick={onShake}
              className="cursor-pointer rounded-xl border border-amber-200/70 bg-gradient-to-b from-amber-300/90 to-amber-500/90 px-2.5 py-1 text-[11px] font-black text-red-950 shadow transition hover:brightness-110 active:translate-y-0.5"
            >
              {t.bauCuaShakeBowl}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function BauCuaQuickBetChip({
  mascot,
  t,
  totalBet,
  myBet,
  matchCount,
  isRevealed,
  canClick,
  onClick,
}: {
  mascot: BauCuaMascot;
  t: BauCuaCopyDict;
  totalBet: number;
  myBet: number;
  matchCount: number;
  isRevealed: boolean;
  canClick: boolean;
  onClick: () => void;
}) {
  const visual = BAU_CUA_MASCOT_VISUALS[mascot];
  const isWinner = isRevealed && matchCount > 0;
  const highlightClass = isWinner
    ? 'border-amber-200 ring-2 ring-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.55)]'
    : isRevealed
      ? `${visual.borderClass} opacity-65`
      : `${visual.borderClass} hover:border-amber-200 hover:brightness-110`;
  const cursorClass = canClick ? 'cursor-pointer active:translate-y-0.5' : 'cursor-default';

  return (
    <button
      type="button"
      data-testid={`bau-cua-mat-${mascot}`}
      disabled={!canClick}
      onClick={onClick}
      className={`relative flex min-w-0 items-center gap-1 rounded-xl border bg-gradient-to-b px-2 py-1 text-left transition-all backdrop-blur-md sm:flex-1 sm:gap-1.5 sm:px-2.5 sm:py-1.5 ${visual.tileBgClass} ${highlightClass} ${cursorClass}`}
    >
      <BauCuaMascotArt kind={mascot} className="h-6 w-6 shrink-0 drop-shadow sm:h-7 sm:w-7" />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex items-center justify-between gap-1">
          <span className={`truncate font-display text-xs font-black ${visual.accentTextClass}`}>
            {getBauCuaMascotLabel(mascot, t)}
          </span>
          {isWinner && (
            <span className="rounded bg-amber-400 px-1 text-[9px] font-black text-red-950">
              ×{matchCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 text-[10px] font-bold text-amber-100/85 tabular-nums">
          <span>{totalBet}</span>
          {myBet > 0 && (
            <span className="rounded-full bg-amber-400 px-1.5 text-[9px] font-black text-red-950">
              +{myBet}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

/** Compact mascot quick-bet strip (2x3 grid on narrow mobile, slim single row on desktop) synced with the 3D betting mat. */
export function BauCuaQuickBetStrip({
  t,
  betsByMascot,
  myBets,
  lastDice,
  isRevealed,
  canClick,
  onSelectMascot,
}: {
  t: BauCuaCopyDict;
  betsByMascot: Partial<Record<BauCuaMascot, number>>;
  myBets: BauCuaPlayerView['bets'][string] | undefined;
  lastDice: BauCuaPlayerView['lastDice'];
  isRevealed: boolean;
  canClick: boolean;
  onSelectMascot: (mascot: BauCuaMascot) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1 sm:flex sm:items-center sm:justify-between sm:gap-1.5">
      {BAU_CUA_MASCOTS.map((mascot) => (
        <BauCuaQuickBetChip
          key={mascot}
          mascot={mascot}
          t={t}
          totalBet={betsByMascot[mascot] ?? 0}
          myBet={sumPlayerMascotBet(myBets, mascot)}
          matchCount={countDieMatches(lastDice, mascot)}
          isRevealed={isRevealed}
          canClick={canClick}
          onClick={() => onSelectMascot(mascot)}
        />
      ))}
    </div>
  );
}
