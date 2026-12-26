import type { Language } from '@bil/engine';
import { type ChangeEvent, useState } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon } from '../primitives';
import type { SaveSlotId, SaveSlotMeta } from '../types';
import { SaveSlotRow } from './_internal/SaveSlotRow';
import { ModalDialog } from './ModalDialog';

/** Props for SaveLoadModal managing local save slots and JSON import/export. */
export interface SaveLoadModalProps {
  open: boolean;
  mode: 'lobby' | 'ingame';
  language: Language;
  slots: Partial<Record<SaveSlotId, SaveSlotMeta | null>>;
  onSaveSlot?: (slotId: SaveSlotId) => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onExportSlot?: (slotId: SaveSlotId) => void;
  onImportJson: (jsonText: string) => { ok: boolean; error?: string } | boolean;
  onClose: () => void;
}

const SLOT_ORDER: SaveSlotId[] = ['autosave', 'slot-1', 'slot-2', 'slot-3', 'slot-4'];

function isValidJson(raw: string): boolean {
  if (!raw) return false;
  try {
    JSON.parse(raw);
    return true;
  } catch {
    return false;
  }
}

function getImportError(res: { ok: boolean; error?: string } | boolean, fallback: string): string {
  return typeof res === 'object' && res.error ? res.error : fallback;
}

/** Modal dialog for managing local save slots (save/load/delete/export/import JSON). */
export function SaveLoadModal({
  open,
  mode,
  language,
  slots,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onExportSlot,
  onImportJson,
  onClose,
}: SaveLoadModalProps) {
  const t = useT(language);
  const [pasteText, setPasteText] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'success'; text: string } | null>(
    null,
  );

  const handleImportText = (raw: string) => {
    const trimmed = raw.trim();
    if (!isValidJson(trimmed)) {
      setFeedback({ kind: 'error', text: t.invalidJsonError });
      return;
    }

    const res = onImportJson(trimmed);
    const ok = typeof res === 'boolean' ? res : res.ok;
    if (ok) {
      setPasteText('');
      setFeedback({ kind: 'success', text: t.importSuccess });
      return;
    }
    setFeedback({ kind: 'error', text: getImportError(res, t.invalidJsonError) });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleImportText(String(reader.result ?? ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSave = onSaveSlot
    ? (slotId: SaveSlotId) => {
        onSaveSlot(slotId);
        setFeedback({ kind: 'success', text: t.savedSuccess });
      }
    : undefined;

  return (
    <ModalDialog open={open} title={t.saveLoadTitle} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        {feedback && (
          <div
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              feedback.kind === 'error'
                ? 'border-rose-400/55 bg-rose-950/70 text-rose-200'
                : 'border-emerald-400/55 bg-emerald-950/70 text-emerald-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="space-y-2.5">
          {SLOT_ORDER.map((slotId, idx) => (
            <SaveSlotRow
              key={slotId}
              slotId={slotId}
              slotIndex={idx}
              mode={mode}
              language={language}
              meta={slots[slotId] ?? null}
              onSave={handleSave}
              onLoad={onLoadSlot}
              onDelete={onDeleteSlot}
              onExport={onExportSlot}
            />
          ))}
        </div>

        <div className="game-panel-inset rounded-xl border border-amber-400/20 p-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-amber-300/85 uppercase">
              <GameIcon name="folder" className="h-3.5 w-3.5" />
              {t.importJson}
            </span>
            <label className="game-btn game-btn-wood rounded-lg px-3 py-1 text-xs">
              <span>{t.importFile}</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
          <textarea
            rows={3}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={t.importPastePlaceholder}
            className="game-panel-inset w-full rounded-lg p-2.5 font-mono text-xs text-amber-50 placeholder:text-amber-200/35 focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/35"
          />
          <div className="mt-2.5 flex justify-end">
            <GameButton variant="sky" size="sm" onClick={() => handleImportText(pasteText)}>
              {t.importSubmit}
            </GameButton>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
