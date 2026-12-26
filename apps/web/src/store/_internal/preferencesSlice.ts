import { soundEngine } from '@bil/audio';
import {
  CAMERA_PRESETS,
  type CameraPreset,
  detectRecommendedQuality,
  useAnimationDirector,
} from '@bil/scene-3d';
import { ANIMATION_SPEEDS, type AudioSettings, type UserPreferences } from '@bil/shared';
import { loadUserPreferences, saveUserPreferences } from '../preferencesManager';
import type { GameStoreState, StoreGet, StoreSet } from './storeTypes';

const CAMERA_ORDER: CameraPreset[] = ['overview', 'isometric', 'topDown'];

function applyAudioToSoundEngine(audio: AudioSettings): AudioSettings {
  soundEngine.setSfxVolume(audio.sfxVolume);
  soundEngine.setBgmVolume(audio.bgmVolume);
  soundEngine.setSfxMuted(audio.sfxMuted);
  soundEngine.setBgmMuted(audio.bgmMuted);
  return soundEngine.getAudioSettings();
}

/** Resolve initial user preferences from localStorage merged with hardware/audio defaults. */
export function resolveInitialPrefs(): UserPreferences {
  const saved = loadUserPreferences();
  const defaults: UserPreferences = {
    language: 'vi',
    quality: detectRecommendedQuality(),
    audio: soundEngine.getAudioSettings(),
    autoCamera: true,
    botChatterEnabled: true,
    fastForwardBots: false,
    autoEndTurn: false,
    nonBlockingTrades: false,
    showDiceRangePreview: false,
    userSpeed: 'normal',
    passAndPlayGate: false,
  };
  const merged: UserPreferences = {
    ...defaults,
    ...saved,
    audio: applyAudioToSoundEngine(saved.audio ?? defaults.audio),
  };
  useAnimationDirector.getState().setSpeed(merged.userSpeed);
  return merged;
}

/** Persist all user preference fields from the current GameStoreState to localStorage. */
export function persistPrefsFromState(s: GameStoreState): void {
  saveUserPreferences({
    language: s.language,
    quality: s.quality,
    audio: s.audio,
    autoCamera: s.autoCamera,
    botChatterEnabled: s.botChatterEnabled,
    fastForwardBots: s.fastForwardBots,
    autoEndTurn: s.autoEndTurn,
    nonBlockingTrades: s.nonBlockingTrades,
    showDiceRangePreview: s.showDiceRangePreview,
    userSpeed: s.userSpeed,
    passAndPlayGate: s.passAndPlayGate,
  });
}

type PreferencesActions = Pick<
  GameStoreState,
  | 'setLanguage'
  | 'setQuality'
  | 'setAudio'
  | 'toggleMute'
  | 'setAutoCamera'
  | 'setBotChatterEnabled'
  | 'setFastForwardBots'
  | 'setAutoEndTurn'
  | 'setNonBlockingTrades'
  | 'setShowDiceRangePreview'
  | 'setPassAndPlayGate'
  | 'selectTile'
  | 'cycleCamera'
  | 'setCamera'
  | 'cycleSpeed'
  | 'dismissCard'
>;

/** Create store actions for user preferences, audio, camera presets, and animation speed. */
export function createPreferencesActions(set: StoreSet, get: StoreGet): PreferencesActions {
  const updatePref = (patch: Partial<GameStoreState>) => {
    set(patch);
    persistPrefsFromState(get());
  };

  return {
    setLanguage: (language) => updatePref({ language }),
    setQuality: (quality) => updatePref({ quality }),

    setAudio: (next) => {
      const audio = applyAudioToSoundEngine(next);
      if (!audio.bgmMuted && get().screen === 'playing') {
        soundEngine.startBgm();
      }
      updatePref({ audio });
    },

    toggleMute: () => {
      soundEngine.setMuted(!soundEngine.isMuted());
      updatePref({ audio: soundEngine.getAudioSettings() });
    },

    setAutoCamera: (autoCamera) => updatePref({ autoCamera }),
    setBotChatterEnabled: (botChatterEnabled) => updatePref({ botChatterEnabled }),
    setFastForwardBots: (fastForwardBots) => updatePref({ fastForwardBots }),
    setAutoEndTurn: (autoEndTurn) => updatePref({ autoEndTurn }),
    setNonBlockingTrades: (nonBlockingTrades) => updatePref({ nonBlockingTrades }),
    setShowDiceRangePreview: (showDiceRangePreview) => updatePref({ showDiceRangePreview }),
    setPassAndPlayGate: (passAndPlayGate) => updatePref({ passAndPlayGate }),
    selectTile: (selectedTileIndex) => set({ selectedTileIndex }),

    cycleCamera: () => {
      const cur = get().cameraPreset;
      const next = CAMERA_ORDER[(CAMERA_ORDER.indexOf(cur) + 1) % CAMERA_ORDER.length]!;
      set({ cameraPreset: next, cameraOverride: { ...CAMERA_PRESETS[next] } });
    },

    setCamera: (presetOrSpec) => {
      if (typeof presetOrSpec === 'string') {
        set({ cameraPreset: presetOrSpec, cameraOverride: { ...CAMERA_PRESETS[presetOrSpec] } });
      } else {
        set({ cameraOverride: presetOrSpec });
      }
    },

    cycleSpeed: () => {
      const cur = get().userSpeed;
      const next = ANIMATION_SPEEDS[(ANIMATION_SPEEDS.indexOf(cur) + 1) % ANIMATION_SPEEDS.length]!;
      useAnimationDirector.getState().setSpeed(next);
      updatePref({ userSpeed: next });
    },

    dismissCard: () => set({ activeCard: null }),
  };
}
