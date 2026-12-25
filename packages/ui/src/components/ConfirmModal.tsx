import { GameButton } from '../primitives';
import { ModalDialog } from './ModalDialog';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/** Reusable confirmation modal for destructive or irreversible user actions (e.g. bankruptcy, quit). */
export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <ModalDialog open={open} title={title} onClose={onCancel} maxWidthClass="max-w-md">
      <p className="text-sm leading-relaxed text-amber-100/85">{message}</p>
      <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-amber-400/15 pt-4">
        <GameButton variant="wood" size="md" data-testid="confirm-modal-cancel" onClick={onCancel}>
          {cancelLabel}
        </GameButton>
        <GameButton
          variant={tone === 'danger' ? 'rose' : 'gold'}
          size="md"
          data-testid="confirm-modal-confirm"
          onClick={onConfirm}
        >
          {confirmLabel}
        </GameButton>
      </div>
    </ModalDialog>
  );
}
