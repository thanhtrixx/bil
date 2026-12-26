import { soundEngine } from '@bil/audio';
import { useAnimationDirector } from '@bil/scene-3d';
import { downloadJsonFile } from '@bil/shared';
import { type SaveSlotId, UI_COPY } from '@bil/ui';
import {
  deleteSlot,
  exportSlotJson,
  importSaveJson,
  loadSlotWithEvents,
  saveToSlot,
} from '../saveManager';
import type { FeedbackHelpers } from './feedbackSlice';
import {
  createPlayingTransitionState,
  type StoreGet,
  type StoreSet,
  saveSlotsPatch,
} from './storeTypes';

/** Create store actions for saving, loading, deleting, exporting, and importing local game slots. */
export function createSaveActions(
  set: StoreSet,
  get: StoreGet,
  feedback: Pick<FeedbackHelpers, 'triggerBanner'>,
) {
  const saveGameToSlot = (slotId: SaveSlotId) => {
    const cur = get().gameState;
    if (!cur) return;
    const slots = saveToSlot(slotId, cur, undefined, get().recentEvents);
    soundEngine.play('saveClick');
    feedback.triggerBanner('saved', UI_COPY[get().language].savedSuccess, 'emerald');
    set(saveSlotsPatch(slots));
  };

  const loadGameFromSlot = (slotId: SaveSlotId) => {
    const loaded = loadSlotWithEvents(slotId);
    if (!loaded) return;
    useAnimationDirector.getState().syncImmediate(loaded.state);
    soundEngine.startBgm();
    set({
      ...createPlayingTransitionState(),
      gameState: loaded.state,
      recentEvents: loaded.events,
      undoStack: [],
    });
  };

  return {
    quickSave: () => saveGameToSlot('slot-1'),
    saveGameToSlot,
    loadGameFromSlot,
    deleteSaveSlot: (slotId: SaveSlotId) => set(saveSlotsPatch(deleteSlot(slotId))),
    exportSaveSlot: (slotId: SaveSlotId) => {
      const json = exportSlotJson(slotId);
      if (json) downloadJsonFile(`bil-monopoly-${slotId}.json`, json);
    },
    importGameJson: (jsonText: string): { ok: boolean; error?: string } => {
      const res = importSaveJson(jsonText);
      if (!res.ok) return { ok: false, error: res.error };
      const slots = saveToSlot('slot-1', res.state, 'Imported');
      useAnimationDirector.getState().syncImmediate(res.state);
      soundEngine.startBgm();
      set({
        ...createPlayingTransitionState(),
        gameState: res.state,
        ...saveSlotsPatch(slots),
        recentEvents: [],
      });
      return { ok: true };
    },
  };
}
