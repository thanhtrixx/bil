import { HandFan, PlayingCard, type PlayingCardProps } from '@bil/ui';
import type { ReactNode } from 'react';
import type { useCardDragToPlay } from './useCardDragToPlay';

/** Per-card display props and drag/click callbacks passed into CardHandDock. */
export interface CardHandDockItem {
  cardProps: Omit<PlayingCardProps, 'size' | 'dealIndex' | 'onClick'>;
  canDrag: boolean;
  wrapperClassName?: string;
  onDragPlay: () => void;
  onClick: () => void;
}

/** Props for the shared drag-enabled playing card hand dock footer. */
export interface CardHandDockProps<TCard extends { readonly id: string }> {
  cards: readonly TCard[];
  ariaLabel: string;
  handTestId: string;
  isCompact: boolean;
  emptyText?: string;
  fanClassName?: string;
  footerClassName?: string;
  toolbar?: ReactNode;
  dragHandlers: ReturnType<typeof useCardDragToPlay>['dragHandlers'];
  renderCardState: (card: TCard, index: number) => CardHandDockItem;
}

const DEFAULT_FOOTER_CLASS =
  'rounded-2xl border border-amber-200/20 bg-stone-950/68 px-2 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)] backdrop-blur-md sm:px-3 sm:py-2';

/** Shared responsive card hand dock wrapping HandFan and drag-to-play PlayingCard items. */
export function CardHandDock<TCard extends { readonly id: string }>({
  cards,
  ariaLabel,
  handTestId,
  isCompact,
  emptyText = '—',
  fanClassName,
  footerClassName = DEFAULT_FOOTER_CLASS,
  toolbar,
  dragHandlers,
  renderCardState,
}: CardHandDockProps<TCard>) {
  const size = isCompact ? 'sm' : 'md';
  return (
    <footer className={footerClassName}>
      {toolbar}
      <div data-testid={handTestId}>
        <HandFan ariaLabel={ariaLabel} emptyText={emptyText} className={fanClassName}>
          {cards.map((card, idx) => {
            const item = renderCardState(card, idx);
            return (
              <div
                key={card.id}
                className={item.wrapperClassName ?? 'shrink-0'}
                {...dragHandlers(item.canDrag, item.onDragPlay)}
              >
                <PlayingCard
                  {...item.cardProps}
                  size={size}
                  dealIndex={idx}
                  onClick={item.onClick}
                />
              </div>
            );
          })}
        </HandFan>
      </div>
    </footer>
  );
}
