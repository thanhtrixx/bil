import { type ReactNode, useEffect, useId, useRef } from 'react';
import { GameIcon } from '../primitives/GameIcons';

interface ModalDialogProps {
  open: boolean;
  title: string;
  onClose?: () => void;
  dismissible?: boolean;
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * Native <dialog> modal following Modern Web Guidance:
 * - Uses showModal() / close() without role="dialog" or aria-modal
 * - Uses overscroll-behavior: contain on dialog:modal and ::backdrop
 * - Supports dismissible={false} for mandatory game-phase modals (Auction / Game Over)
 */
export function ModalDialog({
  open,
  title,
  onClose,
  dismissible = true,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const programmaticCloseRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    programmaticCloseRef.current = false;
    if (!el.open) {
      el.showModal();
    }
    return () => {
      if (el.open) {
        programmaticCloseRef.current = true;
        el.close();
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      closedby={dismissible ? 'any' : 'none'}
      onClose={() => {
        if (!programmaticCloseRef.current && open && dismissible && !ref.current?.open) {
          onClose?.();
        }
      }}
      onCancel={(e) => {
        if (!dismissible) {
          e.preventDefault();
        } else {
          onClose?.();
        }
      }}
      onClick={(e) => {
        if (!dismissible || !ref.current) return;
        // Ignore clicks on child elements or keyboard-triggered clicks (clientX=0, clientY=0)
        if (e.target !== ref.current || (e.clientX === 0 && e.clientY === 0)) return;
        const r = ref.current.getBoundingClientRect();
        const outside =
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (outside) onClose?.();
      }}
      className={`game-panel pointer-events-auto m-auto w-[min(94dvw,100%)] ${maxWidthClass} overscroll-contain rounded-2xl p-0 text-amber-50 backdrop:overflow-hidden backdrop:overscroll-contain`}
    >
      <div className="flex items-center justify-between border-b border-amber-400/25 bg-gradient-to-r from-amber-500/10 via-transparent to-amber-500/10 px-5 py-3.5 shadow-[inset_0_-1px_0_rgba(0,0,0,0.45)]">
        <h1
          id={titleId}
          className="game-font-display text-xl font-extrabold tracking-tight text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]"
        >
          {title}
        </h1>
        {dismissible && onClose && (
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="game-btn game-btn-ghost rounded-lg p-1.5 text-amber-200/80 hover:text-amber-50"
          >
            <GameIcon name="close" className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="max-h-[78dvh] overscroll-contain overflow-y-auto p-5">{children}</div>
    </dialog>
  );
}
