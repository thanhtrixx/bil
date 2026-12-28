import { type PointerEvent as ReactPointerEvent, useCallback, useRef } from 'react';

interface CardDragToPlayHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void;
}

const DEFAULT_THRESHOLD_PX = 52;
const TRAILING_CLICK_SUPPRESS_MS = 260;

function capturePointerSafely(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture?.(pointerId);
  } catch {
    // Ignore jsdom or synthetic pointer events without an active pointer.
  }
}

function releasePointerSafely(el: HTMLElement, pointerId: number): void {
  try {
    if (el.hasPointerCapture && !el.hasPointerCapture(pointerId)) return;
    el.releasePointerCapture?.(pointerId);
  } catch {
    // Ignore jsdom or pointers that were already released.
  }
}

/** Provide upward drag-to-play pointer handlers with capture and trailing-click suppression. */
export function useCardDragToPlay(thresholdPx = DEFAULT_THRESHOLD_PX) {
  const startRef = useRef<{ pointerId: number; y: number; triggered: boolean } | null>(null);
  const suppressedUntilRef = useRef(0);

  const dragHandlers = useCallback(
    (enabled: boolean, onTrigger: () => void): CardDragToPlayHandlers => {
      const finishPointer = (e: ReactPointerEvent<HTMLElement>) => {
        const s = startRef.current;
        if (!s || s.pointerId !== e.pointerId) return;
        releasePointerSafely(e.currentTarget, e.pointerId);
        startRef.current = null;
      };
      return {
        onPointerDown: (e) => {
          if (!enabled) return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          capturePointerSafely(e.currentTarget, e.pointerId);
          startRef.current = { pointerId: e.pointerId, y: e.clientY, triggered: false };
        },
        onPointerMove: (e) => {
          const s = startRef.current;
          if (!enabled || !s || s.triggered || s.pointerId !== e.pointerId) return;
          if (s.y - e.clientY >= thresholdPx) {
            s.triggered = true;
            suppressedUntilRef.current = Date.now() + TRAILING_CLICK_SUPPRESS_MS;
            onTrigger();
          }
        },
        onPointerUp: finishPointer,
        onPointerCancel: finishPointer,
      };
    },
    [thresholdPx],
  );

  const consumeSuppressedClick = useCallback((): boolean => {
    if (Date.now() > suppressedUntilRef.current) return false;
    suppressedUntilRef.current = 0;
    return true;
  }, []);

  return { dragHandlers, consumeSuppressedClick };
}
