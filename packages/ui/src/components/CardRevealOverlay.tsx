import type { Language } from '@bil/engine';
import { useEffect } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon } from '../primitives';
import type { ActiveCardOverlay } from '../types';

/** Props for the 3D flipping Chance / Community Chest card reveal overlay. */
export interface CardRevealOverlayProps {
  card: ActiveCardOverlay;
  language: Language;
  autoDismissMs?: number;
  onDismiss: () => void;
}

function BotCardToast({
  card,
  language,
  onDismiss,
}: {
  card: NonNullable<ActiveCardOverlay>;
  language: Language;
  onDismiss: () => void;
}) {
  const t = useT(language);
  const isChance = card.deck === 'chance';
  return (
    <div
      data-testid="bot-card-toast"
      className="pointer-events-auto fixed top-16 left-1/2 z-30 w-[min(92dvw,24rem)] -translate-x-1/2"
    >
      <div className="game-panel animate-fade-slide-down flex items-start gap-3 rounded-2xl border border-amber-300/60 px-3.5 py-2.5 shadow-xl">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-200/60 bg-amber-500/20 text-amber-200">
          <GameIcon name={isChance ? 'sparkle' : 'bank'} className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-bold tracking-wider text-amber-300 uppercase">
            {card.playerName} · {isChance ? t.cardChance : t.cardChest}
          </div>
          <p className="mt-0.5 text-xs leading-snug font-medium text-amber-50">
            {card.text[language]}
          </p>
        </div>
        <button
          type="button"
          aria-label={t.cardDismiss}
          onClick={onDismiss}
          className="cursor-pointer rounded-lg p-1 text-amber-200/70 transition hover:bg-amber-400/15 hover:text-amber-50"
        >
          <GameIcon name="close" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

/** Fullscreen dismissible 3D-flipping reveal card for Chance and Community Chest draws. */
export function CardRevealOverlay({
  card,
  language,
  autoDismissMs = 1700,
  onDismiss,
}: CardRevealOverlayProps) {
  const t = useT(language);

  useEffect(() => {
    if (!card?.isBot) return;
    const timer = window.setTimeout(onDismiss, autoDismissMs);
    return () => window.clearTimeout(timer);
  }, [card, autoDismissMs, onDismiss]);

  useEffect(() => {
    if (!card || card.isBot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [card, onDismiss]);

  if (!card) return null;
  if (card.isBot) {
    return <BotCardToast card={card} language={language} onDismiss={onDismiss} />;
  }

  const isChance = card.deck === 'chance';
  const deckTitle = isChance ? t.cardChance : t.cardChest;
  const shellTheme = isChance
    ? 'border-amber-300/85 bg-gradient-to-br from-[#9a3412] via-[#b45309] to-[#7c2d12] shadow-[0_24px_60px_rgba(124,45,18,0.65)]'
    : 'border-amber-300/85 bg-gradient-to-br from-[#1e3a8a] via-[#1d4ed8] to-[#0f172a] shadow-[0_24px_60px_rgba(23,37,84,0.72)]';
  const emblemTheme = isChance
    ? 'border-amber-200/80 bg-amber-950/55 text-amber-200'
    : 'border-amber-200/80 bg-slate-950/55 text-amber-200';

  return (
    <div
      role="presentation"
      onClick={onDismiss}
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#0d0805]/76 p-4 backdrop-blur-[2px] [perspective:1000px]"
    >
      <div
        role="presentation"
        onClick={(e) => e.stopPropagation()}
        className={`animate-card-flip-in w-[min(90dvw,23.5rem)] rounded-3xl border-2 p-2.5 text-amber-50 ${shellTheme}`}
      >
        <div className="rounded-2xl border border-amber-200/65 bg-black/15 p-1">
          <div className="flex flex-col items-center rounded-xl border border-amber-200/40 px-5 py-5 text-center">
            <div className="text-[10px] font-bold tracking-[0.18em] text-amber-100/80 uppercase">
              {t.cardDrawnBy}: {card.playerName}
            </div>

            <div
              className={`mt-3 flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-lg ${emblemTheme}`}
            >
              <GameIcon name={isChance ? 'sparkle' : 'bank'} className="h-6 w-6" />
            </div>

            <h2 className="game-font-display mt-2.5 text-xl font-extrabold tracking-tight text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
              {deckTitle}
            </h2>

            <div className="game-deed-paper mt-4 w-full rounded-xl p-4 text-sm leading-relaxed font-bold text-[#231b15] sm:text-base">
              {card.text[language]}
            </div>

            <GameButton
              variant="gold"
              size="lg"
              data-testid="card-dismiss-btn"
              onClick={onDismiss}
              className="mt-5 w-full"
            >
              {t.cardDismiss}
            </GameButton>
          </div>
        </div>
      </div>
    </div>
  );
}
