import { type Language, MAPS } from '@bil/engine';
import { useT } from '../../i18n/translations';
import { GameButton, GameIcon } from '../../primitives';
import type { SaveSlotId, SaveSlotMeta } from '../../types';

interface SaveSlotRowProps {
  slotId: SaveSlotId;
  slotIndex: number;
  mode: 'lobby' | 'ingame';
  language: Language;
  meta: SaveSlotMeta | null;
  onSave?: (slotId: SaveSlotId) => void;
  onLoad: (slotId: SaveSlotId) => void;
  onDelete: (slotId: SaveSlotId) => void;
  onExport?: (slotId: SaveSlotId) => void;
}

function withPlayerKeys(players: SaveSlotMeta['players']) {
  const seen = new Map<string, number>();
  return players.map((p) => {
    const base = `${p.name}|${p.color}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { ...p, rowKey: `${base}|${count}` };
  });
}

function SaveSlotMetadata({ meta }: { meta: SaveSlotMeta }) {
  const keyedPlayers = withPlayerKeys(meta.players);
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-amber-200/65">
      <span className="tabular-nums">{new Date(meta.savedAt).toLocaleString()}</span>
      <div className="flex flex-wrap gap-1.5">
        {keyedPlayers.map((p) => (
          <span
            key={p.rowKey}
            className={`inline-flex items-center gap-1 rounded border border-amber-400/15 bg-[#120d0a]/80 px-1.5 py-0.5 tabular-nums ${
              p.bankrupt ? 'line-through opacity-50' : 'text-amber-100'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full border border-white/30"
              style={{ backgroundColor: p.color }}
            />
            {p.name}: ${p.cash}
          </span>
        ))}
      </div>
    </div>
  );
}

function SaveSlotActions({
  slotId,
  isAuto,
  mode,
  meta,
  language,
  onSave,
  onLoad,
  onDelete,
  onExport,
}: {
  slotId: SaveSlotId;
  isAuto: boolean;
  mode: 'lobby' | 'ingame';
  meta: SaveSlotMeta | null;
  language: Language;
  onSave?: (slotId: SaveSlotId) => void;
  onLoad: (slotId: SaveSlotId) => void;
  onDelete: (slotId: SaveSlotId) => void;
  onExport?: (slotId: SaveSlotId) => void;
}) {
  const t = useT(language);
  const canSave = mode === 'ingame' && !isAuto && Boolean(onSave);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {canSave && onSave && (
        <GameButton variant="gold" size="sm" onClick={() => onSave(slotId)}>
          {meta ? t.overwriteAction : t.saveAction}
        </GameButton>
      )}

      {meta && (
        <>
          <GameButton variant="emerald" size="sm" onClick={() => onLoad(slotId)}>
            {t.loadAction}
          </GameButton>
          {onExport && (
            <GameButton variant="wood" size="sm" onClick={() => onExport(slotId)}>
              {t.exportJson}
            </GameButton>
          )}
          <GameButton variant="rose" size="sm" onClick={() => onDelete(slotId)}>
            {t.deleteAction}
          </GameButton>
        </>
      )}
    </div>
  );
}

/** Single save slot row inside SaveLoadModal (preserves rounded-xl selector and exact action labels for E2E). */
export function SaveSlotRow({
  slotId,
  slotIndex,
  mode,
  language,
  meta,
  onSave,
  onLoad,
  onDelete,
  onExport,
}: SaveSlotRowProps) {
  const t = useT(language);
  const isAuto = slotId === 'autosave';
  const slotTitle = isAuto ? t.autosaveSlot : meta?.name || `${t.manualSlot} ${slotIndex}`;

  return (
    <div className="game-panel-inset flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 px-3.5 py-2.5 transition-colors hover:border-amber-400/40">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <GameIcon name={isAuto ? 'bolt' : 'save'} className="h-4 w-4 text-amber-300" />
          <span className="game-font-display text-sm font-bold text-amber-50">{slotTitle}</span>
          {meta ? (
            <span className="rounded border border-amber-400/30 bg-[#2a1f18] px-2 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
              {MAPS[meta.mapId].name[language]} • {t.turn} {meta.turnNumber}
            </span>
          ) : (
            <span className="text-xs text-amber-200/45 italic">{t.emptySlot}</span>
          )}
        </div>
        {meta && <SaveSlotMetadata meta={meta} />}
      </div>

      <SaveSlotActions
        slotId={slotId}
        isAuto={isAuto}
        mode={mode}
        meta={meta}
        language={language}
        onSave={onSave}
        onLoad={onLoad}
        onDelete={onDelete}
        onExport={onExport}
      />
    </div>
  );
}
