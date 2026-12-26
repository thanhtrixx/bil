import { type GameCommand, type GameState, getBoardConfig, type Language } from '@bil/engine';
import { useT } from '../i18n/translations';
import { AuctionContent } from './_internal/AuctionParts';
import { ModalDialog } from './ModalDialog';

interface AuctionModalProps {
  gameState: GameState;
  language: Language;
  localPlayerId?: string | null;
  canFastResolveBots?: boolean;
  onFastResolveBots?: () => void;
  onDispatch: (cmd: GameCommand) => void;
}

/** Mandatory gavel-podium auction modal displayed during active property auctions. */
export function AuctionModal({
  gameState,
  language,
  localPlayerId,
  canFastResolveBots,
  onFastResolveBots,
  onDispatch,
}: AuctionModalProps) {
  const t = useT(language);
  const auction = gameState.auction;
  const open = gameState.phase === 'AUCTION' && auction !== null;

  if (!open || !auction) {
    return (
      <ModalDialog open={false} title={t.auctionTitle}>
        {null}
      </ModalDialog>
    );
  }

  const board = getBoardConfig(gameState.mapId);

  return (
    <ModalDialog open={open} title={t.auctionTitle} dismissible={false} maxWidthClass="max-w-2xl">
      <AuctionContent
        key={auction.tileIndex}
        gameState={gameState}
        auction={auction}
        board={board}
        language={language}
        localPlayerId={localPlayerId}
        canFastResolveBots={canFastResolveBots}
        onFastResolveBots={onFastResolveBots}
        onDispatch={onDispatch}
      />
    </ModalDialog>
  );
}
