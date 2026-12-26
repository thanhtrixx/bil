import { soundEngine } from '@bil/audio';
import {
  CAMERA_PRESETS,
  type CameraPreset,
  type CameraTargetSpec,
  detectRecommendedQuality,
  useAnimationDirector,
} from '@bil/scene-3d';
import { ANIMATION_SPEEDS, type AudioSettings, cycleNext, type UserPreferences } from '@bil/shared';
import { loadUserPreferences, saveUserPreferences } from '../preferencesManager';
import type { GameStoreData, StoreGet, StoreSet } from './storeTypes';

const CAMERA_ORDER: readonly CameraPreset[] = ['overview', 'isometric', 'topDown'];

function applyAudioToSoundEngine(audio: AudioSettings): AudioSettings {
  soundEngine.setSfxVolume(audio.sfxVolume);
  soundEngine.setBgmVolume(audio.bgmVolume);
  soundEngine.setSfxMuted(audio.sfxMuted);
  soundEngine.setBgmMuted(audio.bgmMuted);
  return soundEngine.getAudioSettings();
}

function persistPrefsFromState(s: GameStoreData): void {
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

/** Create store actions for user preferences, audio, camera presets, and animation speed. */
export function createPreferencesActions(set: StoreSet, get: StoreGet) {
  const updatePref = (patch: Partial<UserPreferences>) => {
    set(patch);
    persistPrefsFromState(get());
  };
  const setPref =
    <K extends keyof UserPreferences>(key: K) =>
    (value: UserPreferences[K]) =>
      updatePref({ [key]: value });

  return {
    setLanguage: setPref('language'),
    setQuality: setPref('quality'),
    setAudio: (next: AudioSettings) => {
      const audio = applyAudioToSoundEngine(next);
      if (!audio.bgmMuted && get().screen === 'playing') soundEngine.startBgm();
      updatePref({ audio });
    },
    toggleMute: () => {
      soundEngine.setMuted(!soundEngine.isMuted());
      updatePref({ audio: soundEngine.getAudioSettings() });
    },
    setAutoCamera: setPref('autoCamera'),
    setBotChatterEnabled: setPref('botChatterEnabled'),
    setFastForwardBots: setPref('fastForwardBots'),
    setAutoEndTurn: setPref('autoEndTurn'),
    setNonBlockingTrades: setPref('nonBlockingTrades'),
    setShowDiceRangePreview: setPref('showDiceRangePreview'),
    setPassAndPlayGate: setPref('passAndPlayGate'),
    selectTile: (selectedTileIndex: number | null) => set({ selectedTileIndex }),
    cycleCamera: () => {
      const next = cycleNext(CAMERA_ORDER, get().cameraPreset);
      set({ cameraPreset: next, cameraOverride: { ...CAMERA_PRESETS[next] } });
    },
    setCamera: (presetOrSpec: CameraPreset | CameraTargetSpec) => {
      if (typeof presetOrSpec === 'string') {
        set({ cameraPreset: presetOrSpec, cameraOverride: { ...CAMERA_PRESETS[presetOrSpec] } });
      } else {
        set({ cameraOverride: presetOrSpec });
      }
    },
    cycleSpeed: () => {
      const next = cycleNext(ANIMATION_SPEEDS, get().userSpeed);
      useAnimationDirector.getState().setSpeed(next);
      updatePref({ userSpeed: next });
    },
    dismissCard: () => set({ activeCard: null }),
  };
}
