import { CAMERA_PRESETS } from '@bil/scene-3d';
import { create } from 'zustand';
import { createFeedbackHelpers } from './_internal/feedbackSlice';
import { createMatchActions } from './_internal/matchSlice';
import { createOnlineActions } from './_internal/onlineSlice';
import { createPreferencesActions, resolveInitialPrefs } from './_internal/preferencesSlice';
import { createSaveActions } from './_internal/saveSlice';
import { type GameStoreState, hasAnySave } from './_internal/storeTypes';
import { listSaveSlots } from './saveManager';

/** Root Zustand store wiring LocalGameSession, RemoteGameSession, AnimationDirector, SoundEngine, and saves. */
export const useGameStore = create<GameStoreState>((set, get) => {
  const initialSlots = listSaveSlots();
  const initialPrefs = resolveInitialPrefs();
  const feedback = createFeedbackHelpers(set, get);
  const online = createOnlineActions(set, get, feedback);

  return {
    screen: 'lobby',
    gameState: null,
    lastGameConfig: null,
    saveSlots: initialSlots,
    hasSavedGame: hasAnySave(initialSlots),
    ...initialPrefs,
    undoStack: [],
    selectedTileIndex: null,
    recentEvents: [],
    cameraPreset: 'overview',
    cameraOverride: CAMERA_PRESETS.overview,
    activeCard: null,
    activeBanner: null,
    botChatter: null,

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
    }),
    ...createPreferencesActions(set, get),
    ...createSaveActions(set, get, feedback),
    ...online.actions,
  };
});
