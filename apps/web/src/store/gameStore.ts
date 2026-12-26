import { CAMERA_PRESETS } from '@bil/scene-3d';
import { create } from 'zustand';
import { createFeedbackHelpers } from './_internal/feedbackSlice';
import { createMatchActions } from './_internal/matchSlice';
import { createOnlineActions } from './_internal/onlineSlice';
import { createPreferencesActions, resolveInitialPrefs } from './_internal/preferencesSlice';
import { createSaveActions } from './_internal/saveSlice';
import { CLEAR_OVERLAYS, type GameStoreData, saveSlotsPatch } from './_internal/storeTypes';
import { listSaveSlots } from './saveManager';

type GameStoreState = GameStoreData &
  ReturnType<typeof createMatchActions> &
  ReturnType<typeof createPreferencesActions> &
  ReturnType<typeof createSaveActions> &
  ReturnType<typeof createOnlineActions>['actions'];

/** Root Zustand store wiring LocalGameSession, RemoteGameSession, AnimationDirector, SoundEngine, and saves. */
export const useGameStore = create<GameStoreState>((set, get) => {
  const feedback = createFeedbackHelpers(set, get);
  const save = createSaveActions(set, get, feedback);
  const online = createOnlineActions(set, get, feedback);

  return {
    screen: 'lobby',
    gameState: null,
    lastGameConfig: null,
    ...saveSlotsPatch(listSaveSlots()),
    ...resolveInitialPrefs(),
    undoStack: [],
    selectedTileIndex: null,
    recentEvents: [],
    cameraPreset: 'overview',
    cameraOverride: CAMERA_PRESETS.overview,
    ...CLEAR_OVERLAYS,
    onlineMode: false,
    onlineRoom: null,
    onlinePlayerId: null,
    onlineConnectionStatus: 'disconnected',
    onlineError: null,
    onlineEmote: null,
    ...createMatchActions(set, get, {
      clearFeedbackTimers: feedback.clearFeedbackTimers,
      processEventsAndFeedback: feedback.processEventsAndFeedback,
      sendOnlineCommand: online.sendOnlineCommand,
      loadGameFromSlot: save.loadGameFromSlot,
      leaveOnlineRoom: online.actions.leaveOnlineRoom,
    }),
    ...createPreferencesActions(set, get),
    ...save,
    ...online.actions,
  };
});
