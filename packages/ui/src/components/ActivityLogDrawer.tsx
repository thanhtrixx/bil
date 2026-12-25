import type { DomainEvent, GameState, Language } from '@bil/engine';
import { useMemo, useState } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon } from '../primitives';
import type { LogCategory } from '../types';
import { type FormattedEventEntry, formatDomainEvent } from './_internal/eventFormatters';
import { ModalDialog } from './ModalDialog';

/** Format a DomainEvent into a localized text entry and filter category for the activity feed. */
export function formatEventEntry(
  ev: DomainEvent,
  state: GameState,
  lang: Language,
): FormattedEventEntry {
  return formatDomainEvent(ev, state, lang);
}

interface ActivityLogDrawerProps {
  open: boolean;
  gameState: GameState;
  language: Language;
  events: readonly DomainEvent[];
  onFocusTile?: (tileIndex: number) => void;
  onClose: () => void;
}

const CATEGORY_DOT_COLORS: Record<LogCategory, string> = {
  all: 'bg-amber-300',
  trade: 'bg-amber-400',
  rent: 'bg-sky-400',
  build: 'bg-emerald-400',
  auction: 'bg-rose-400',
  movement: 'bg-stone-300',
  other: 'bg-amber-200/60',
};

/** Filterable match activity log modal displaying recent DomainEvents by category and player. */
export function ActivityLogDrawer({
  open,
  gameState,
  language,
  events,
  onFocusTile,
  onClose,
}: ActivityLogDrawerProps) {
  const t = useT(language);
  const [category, setCategory] = useState<LogCategory>('all');
  const [playerFilter, setPlayerFilter] = useState<string>('all');

  const categories: Array<{ id: LogCategory; label: string }> = [
    { id: 'all', label: t.logFilterAll },
    { id: 'trade', label: t.logFilterTrade },
    { id: 'rent', label: t.logFilterRent },
    { id: 'build', label: t.logFilterBuild },
    { id: 'auction', label: t.logFilterAuction },
    { id: 'movement', label: t.logFilterMovement },
  ];

  const filteredEntries = useMemo(() => {
    return events
      .map((ev, index) => ({
        index,
        ...formatEventEntry(ev, gameState, language),
      }))
      .filter((entry) => {
        if (category !== 'all' && entry.category !== category) return false;
        if (playerFilter !== 'all' && !entry.playerIds.includes(playerFilter)) return false;
        return true;
      })
      .reverse();
  }, [events, gameState, language, category, playerFilter]);

  return (
    <ModalDialog open={open} title={t.activityLogTitle} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <GameButton
              key={cat.id}
              variant={category === cat.id ? 'gold' : 'ghost'}
              size="sm"
              onClick={() => setCategory(cat.id)}
            >
              {cat.label}
            </GameButton>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label={t.logFilterPlayer}
            value={playerFilter}
            onChange={(e) => setPlayerFilter(e.target.value)}
            className="game-panel-inset rounded-xl px-2.5 py-1.5 text-xs font-medium text-amber-50 focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/35"
          >
            <option value="all" className="bg-[#1b1512]">
              {t.logAllPlayers}
            </option>
            {gameState.players.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#1b1512]">
                {p.name}
              </option>
            ))}
          </select>
          <span className="shrink-0 text-xs font-semibold text-amber-200/70 tabular-nums">
            {filteredEntries.length} {t.logCount}
          </span>
        </div>
      </div>

      <div
        data-testid="activity-log-list"
        className="game-panel-inset max-h-[55dvh] space-y-1.5 overflow-y-auto rounded-xl border border-amber-400/20 p-3"
      >
        {filteredEntries.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 py-8 text-center text-xs text-amber-200/55">
            <GameIcon name="scroll" className="h-5 w-5 text-amber-300/60" />
            <p>{t.logEmpty}</p>
          </div>
        ) : (
          filteredEntries.map((entry) => (
            <div
              key={entry.index}
              className="flex items-start justify-between gap-2.5 rounded-lg border border-amber-400/12 bg-[#211812]/80 px-3 py-2 text-xs leading-relaxed text-amber-50/90"
            >
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${CATEGORY_DOT_COLORS[entry.category]}`}
                />
                <span>{entry.text}</span>
              </div>
              {entry.tileIndex !== undefined && onFocusTile && (
                <button
                  type="button"
                  title={t.propLocateTile}
                  onClick={() => {
                    onClose();
                    onFocusTile(entry.tileIndex!);
                  }}
                  className="shrink-0 cursor-pointer rounded p-1 text-amber-300/75 hover:bg-amber-500/15 hover:text-amber-200"
                >
                  <GameIcon name="map" className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </ModalDialog>
  );
}
