import { soundEngine } from '@bil/audio';
import { useAnimationDirector } from '@bil/scene-3d';
import { downloadJsonFile } from '@bil/shared';
import { UI_COPY } from '@bil/ui';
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
  type GameStoreState,
  hasAnySave,
  type StoreGet,
  type StoreSet,
} from './storeTypes';

type SaveActions = Pick<
  GameStoreState,
  | 'quickSave'
  | 'saveGameToSlot'
  | 'loadGameFromSlot'
  | 'deleteSaveSlot'
  | 'exportSaveSlot'
  | 'importGameJson'
>;

/** Create store actions for saving, loading, deleting, exporting, and importing local game slots. */
export function createSaveActions(
  set: StoreSet,
  get: StoreGet,
  feedback: Pick<FeedbackHelpers, 'triggerBanner'>,
): SaveActions {
  return {
    quickSave: () => {
      get().saveGameToSlot('slot-1');
    },

    saveGameToSlot: (slotId) => {
      const cur = get().gameState;
      if (!cur) return;
      const slots = saveToSlot(slotId, cur, undefined, get().recentEvents);
      soundEngine.play('saveClick');
      feedback.triggerBanner('saved', UI_COPY[get().language].savedSuccess, 'emerald');
      set({ saveSlots: slots, hasSavedGame: hasAnySave(slots) });
    },

    loadGameFromSlot: (slotId) => {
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
    },

    deleteSaveSlot: (slotId) => {
      const slots = deleteSlot(slotId);
      set({ saveSlots: slots, hasSavedGame: hasAnySave(slots) });
    },

    exportSaveSlot: (slotId) => {
      const json = exportSlotJson(slotId);
      if (!json) return;
      downloadJsonFile(`bil-monopoly-${slotId}.json`, json);
    },

    importGameJson: (jsonText) => {
      const res = importSaveJson(jsonText);
      if (!res.ok) return { ok: false, error: res.error };
      const slots = saveToSlot('slot-1', res.state, 'Imported');
      useAnimationDirector.getState().syncImmediate(res.state);
      soundEngine.startBgm();
      set({
        ...createPlayingTransitionState(),
        gameState: res.state,
        saveSlots: slots,
        hasSavedGame: true,
        recentEvents: [],
      });
      return { ok: true };
    },
  };
}
