import type { UnoCard, UnoColor, UnoPlayerView } from '@bil/game-uno';
import type { UnoStageCardRef, UnoStageSeat } from '@bil/scene-3d/tabletop';
import type { PlayingCardTone, SeatStripItem, UI_COPY } from '@bil/ui';
import { buildBaseSeatStripItem } from '../../shared';

type CopyDict = (typeof UI_COPY)['vi'] | (typeof UI_COPY)['en'];

/** Display mapping for rendering an UnoCard with @bil/ui PlayingCard. */
export interface UnoCardDisplay {
  label: string;
  cornerLabel: string;
  sublabel?: string;
  tone: PlayingCardTone;
}

/** Snapshot of UNO view fields compared across updates to trigger 3D stage nonces. */
export interface UnoNonceSnapshot {
  initialized: boolean;
  topId: string | null;
  drawCount: number;
  handLen: number;
  winnerId: string | null;
  vulnerableId: string | null;
  confetti: boolean;
}

const VALUE_DISPLAY: Record<UnoCard['value'], { label: string; corner: string; sub?: string }> = {
  '0': { label: '0', corner: '0' },
  '1': { label: '1', corner: '1' },
  '2': { label: '2', corner: '2' },
  '3': { label: '3', corner: '3' },
  '4': { label: '4', corner: '4' },
  '5': { label: '5', corner: '5' },
  '6': { label: '6', corner: '6' },
  '7': { label: '7', corner: '7' },
  '8': { label: '8', corner: '8' },
  '9': { label: '9', corner: '9' },
  skip: { label: '⊘', corner: '⊘', sub: 'SKIP' },
  reverse: { label: '⇄', corner: '⇄', sub: 'REV' },
  draw2: { label: '+2', corner: '+2', sub: 'DRAW' },
  wild: { label: 'W', corner: '★', sub: 'WILD' },
  wild4: { label: '+4', corner: '+4', sub: 'WILD' },
};

const WILD_BADGE_STYLE =
  'border-amber-200/80 bg-gradient-to-br from-rose-500 via-amber-400 to-blue-600 text-white';

/** Convert a domain UnoCard into props for the shared PlayingCard HUD primitive. */
export function getUnoCardDisplay(card: UnoCard): UnoCardDisplay {
  const info = VALUE_DISPLAY[card.value];
  return { label: info.label, cornerLabel: info.corner, sublabel: info.sub, tone: card.color };
}

/** Return localized display label for one of the four UNO suit colors. */
export function getUnoColorLabel(color: UnoColor, t: CopyDict): string {
  const labels: Record<UnoColor, string> = {
    red: t.unoColorRed,
    yellow: t.unoColorYellow,
    green: t.unoColorGreen,
    blue: t.unoColorBlue,
  };
  return labels[color];
}

/** Tailwind background + ring styling for active UNO suit color pills and wild picker buttons. */
export const UNO_COLOR_STYLES: Record<UnoColor, string> = {
  red: 'bg-red-600 border-rose-200/80 text-white',
  yellow: 'bg-amber-400 border-amber-50/90 text-amber-950',
  green: 'bg-emerald-600 border-emerald-200/80 text-white',
  blue: 'bg-blue-600 border-sky-200/80 text-white',
};

/** Return Tailwind badge classes for the compact top-discard indicator card. */
export function resolveUnoTopBadgeStyle(card: UnoCard | null): string {
  if (!card) return 'border-amber-200/30 bg-stone-900/75 text-amber-100';
  return card.color === 'wild' ? WILD_BADGE_STYLE : UNO_COLOR_STYLES[card.color];
}

/** Return Tailwind button classes for the compact mini draw-pile button. */
export function resolveUnoDrawBtnTone(canDraw: boolean, pendingDrawCount: number): string {
  if (!canDraw) {
    return 'border-amber-200/20 bg-stone-950/55 text-amber-100/50 cursor-not-allowed';
  }
  if (pendingDrawCount > 0) {
    return 'border-rose-300/80 bg-rose-900/85 text-white shadow-[0_0_16px_rgba(244,63,94,0.45)] hover:bg-rose-800 cursor-pointer';
  }
  return 'border-amber-300/75 bg-stone-900/88 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.3)] hover:bg-stone-800 cursor-pointer';
}

/** Convert a domain UnoCard into the minimal card reference consumed by UnoStage3D. */
export function toUnoStageCardRef(card: UnoCard): UnoStageCardRef {
  return { id: card.id, color: card.color, value: card.value };
}

/** Map projected UNO players into UnoStage3D seat descriptors around the 3D table. */
export function buildUnoStageSeats(
  view: UnoPlayerView,
  localPlayerId: string | null,
): UnoStageSeat[] {
  return view.players.map((p) => {
    const handCount = view.handCounts[p.id] ?? 0;
    return {
      id: p.id,
      name: p.name,
      handCount,
      isActive: view.activePlayerId === p.id,
      isLocal: p.id === localPlayerId,
      isUnoAlert: handCount === 1 || view.unoCalledIds.includes(p.id),
    };
  });
}

/** Compute which UnoStage3D animation nonces should increment between consecutive snapshots. */
export function resolveUnoNonceDeltas(prev: UnoNonceSnapshot, next: UnoNonceSnapshot) {
  const play = next.topId !== null && next.topId !== prev.topId;
  const draw = next.drawCount < prev.drawCount || next.handLen > prev.handLen;
  const newlyWon = Boolean(next.winnerId && next.winnerId !== prev.winnerId);
  const burst =
    newlyWon || next.vulnerableId !== prev.vulnerableId || (next.confetti && !prev.confetti);
  return { play, draw, burst };
}

/** Map a single projected UNO player into a shared SeatStripItem for GameTableHeader. */
export function buildSingleUnoSeatItem(
  player: UnoPlayerView['players'][number],
  view: UnoPlayerView,
  localPlayerId: string | null,
  isSpectator: boolean,
  t: CopyDict,
  onCatchUno: (targetId: string) => void,
): SeatStripItem {
  const count = view.handCounts[player.id] ?? 0;
  const canCatch =
    !isSpectator &&
    view.unoVulnerablePlayerId === player.id &&
    localPlayerId !== null &&
    player.id !== localPlayerId;
  return {
    ...buildBaseSeatStripItem(
      player,
      view.activePlayerId,
      localPlayerId,
      `${count} ${t.unoCardsUnit}`,
    ),
    alertText: count === 1 || view.unoCalledIds.includes(player.id) ? 'UNO!' : undefined,
    actionLabel: canCatch ? t.unoCatchUno : undefined,
    actionTestId: canCatch ? `uno-catch-${player.id}` : undefined,
    onAction: canCatch ? () => onCatchUno(player.id) : undefined,
  };
}

/** Derive local player turn, UNO call, draw, and pass availability flags from projected state. */
export function deriveUnoTurnFlags(
  view: UnoPlayerView,
  localPlayerId: string | null,
  isSpectator: boolean,
) {
  const isMyTurn = !isSpectator && localPlayerId !== null && view.activePlayerId === localPlayerId;
  const alreadySafe =
    localPlayerId !== null &&
    view.unoCalledIds.includes(localPlayerId) &&
    view.unoVulnerablePlayerId !== localPlayerId;
  const myCount = view.myHand.length;
  const canCallUno =
    !isSpectator &&
    localPlayerId !== null &&
    !alreadySafe &&
    (myCount === 1 || (myCount === 2 && isMyTurn));
  return {
    isMyTurn,
    canCallUno,
    canDraw: isMyTurn && view.drawnPlayableCardId === null,
    canPass: isMyTurn && view.drawnPlayableCardId !== null && !view.config.forcePlayAfterDraw,
  };
}
