import type { TienLenPlayerView } from '@bil/game-tien-len';
import { GameButton, UI_COPY } from '@bil/ui';
import { useEffect, useMemo, useState } from 'react';
import { CardHandDock, toPlayingCardProps, type useCardDragToPlay } from '../../shared';
import {
  evaluateTienLenSelection,
  formatTienLenComboSummary,
  type TienLenLanguage,
} from './tienLenViewHelpers';

type HandCard = TienLenPlayerView['myHand'][number];

function pruneSelection(prev: Set<string>, hand: readonly { id: string }[], won: boolean) {
  if (prev.size === 0 || won) return prev.size === 0 ? prev : new Set<string>();
  const ids = new Set(hand.map((c) => c.id));
  const next = new Set([...prev].filter((id) => ids.has(id)));
  return next.size === prev.size ? prev : next;
}

function toggleCardInSet(prev: Set<string>, cardId: string): Set<string> {
  const next = new Set(prev);
  if (!next.delete(cardId)) next.add(cardId);
  return next;
}

/** Manage Tiến Lên hand card selection state, legality evaluation, and play/pass actions. */
export function useTienLenHandActions(
  view: TienLenPlayerView,
  isMyTurn: boolean,
  isSpectator: boolean,
  consumeSuppressedClick: () => boolean,
  onPlayCards: (ids: string[]) => void,
  onPass: () => void,
) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setSelectedIds((prev) => pruneSelection(prev, view.myHand, view.winnerId !== null));
  }, [view.myHand, view.winnerId]);

  const selectedCards = useMemo(
    () => view.myHand.filter((c) => selectedIds.has(c.id)),
    [view.myHand, selectedIds],
  );
  const evaluation = useMemo(
    () => evaluateTienLenSelection(view, selectedCards, isMyTurn),
    [view, selectedCards, isMyTurn],
  );
  const clear = () => setSelectedIds(new Set());
  const toggleCard = (cardId: string) => {
    if (isSpectator || consumeSuppressedClick()) return;
    setSelectedIds((prev) => toggleCardInSet(prev, cardId));
  };
  const play = () => {
    if (!evaluation.canPlay) return;
    clear();
    onPlayCards(selectedCards.map((c) => c.id));
  };
  const dragPlayCard = (card: HandCard, selected: boolean) => {
    if (selected && evaluation.canPlay) {
      play();
      return;
    }
    if (selected || selectedIds.size > 0) return;
    if (!evaluateTienLenSelection(view, [card], isMyTurn).canPlay) return;
    clear();
    onPlayCards([card.id]);
  };
  const pass = () => {
    if (!isMyTurn || !view.currentTrick) return;
    clear();
    onPass();
  };
  return { selectedIds, selectedCards, evaluation, clear, toggleCard, play, dragPlayCard, pass };
}

/** Props for the Tiến Lên hand dock and action toolbar section. */
export interface TienLenHandSectionProps {
  language: TienLenLanguage;
  view: TienLenPlayerView;
  isMyTurn: boolean;
  isCompact: boolean;
  hand: ReturnType<typeof useTienLenHandActions>;
  dragHandlers: ReturnType<typeof useCardDragToPlay>['dragHandlers'];
}

/** Interactive Tiến Lên player hand dock with selection summary toolbar and drag-to-play cards. */
export function TienLenHandSection({
  language,
  view,
  isMyTurn,
  isCompact,
  hand,
  dragHandlers,
}: TienLenHandSectionProps) {
  const t = UI_COPY[language];
  const selectedCount = hand.selectedCards.length;
  const canPass = isMyTurn && view.currentTrick !== null;
  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span className="rounded-lg border border-amber-200/25 bg-stone-900/90 px-2 py-0.5 text-amber-200 tabular-nums">
          {selectedCount} {t.tienLenCardsUnit}
        </span>
        {hand.evaluation.combo && (
          <span className="rounded-lg border border-emerald-300/45 bg-emerald-950/80 px-2 py-0.5 text-emerald-200">
            {formatTienLenComboSummary(hand.evaluation.combo, language)}
          </span>
        )}
        {hand.evaluation.isBomb && (
          <span className="rounded-lg border border-rose-300/65 bg-rose-700 px-2 py-0.5 font-black text-white">
            {t.tienLenBombCut}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <GameButton variant="ghost" size="sm" disabled={!selectedCount} onClick={hand.clear}>
          {t.tienLenClearSelection}
        </GameButton>
        <GameButton
          variant="wood"
          size="sm"
          data-testid="tien-len-pass-btn"
          disabled={!canPass}
          onClick={hand.pass}
        >
          {t.tienLenPass}
        </GameButton>
        <GameButton
          variant="gold"
          size="sm"
          data-testid="tien-len-play-btn"
          disabled={!hand.evaluation.canPlay}
          onClick={hand.play}
        >
          {t.tienLenPlayCards}
        </GameButton>
      </div>
    </div>
  );
  return (
    <CardHandDock
      cards={view.myHand}
      ariaLabel={t.tienLenTitle}
      handTestId="tien-len-hand"
      isCompact={isCompact}
      fanClassName="touch-pan-x"
      footerClassName="pointer-events-auto space-y-1.5 rounded-2xl border border-amber-300/30 bg-stone-950/72 px-2.5 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md sm:px-3"
      toolbar={toolbar}
      dragHandlers={dragHandlers}
      renderCardState={(card) => {
        const cardProps = toPlayingCardProps(card);
        const selected = hand.selectedIds.has(card.id);
        const canDrag =
          isMyTurn &&
          (selected
            ? hand.evaluation.canPlay
            : selectedCount === 0 && evaluateTienLenSelection(view, [card], true).canPlay);
        return {
          canDrag,
          wrapperClassName: `inline-flex shrink-0 ${selected ? 'relative z-20' : ''}`,
          onDragPlay: () => hand.dragPlayCard(card, selected),
          onClick: () => hand.toggleCard(card.id),
          cardProps: {
            ...cardProps,
            selected,
            playable: isMyTurn && !selected,
            testId: `tien-len-card-${card.id}`,
            ariaLabel: cardProps.label,
          },
        };
      }}
    />
  );
}
