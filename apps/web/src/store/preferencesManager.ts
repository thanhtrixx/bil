import {
  type AudioSettings,
  readStoredJson,
  removeStoredKey,
  type UserPreferences,
  writeStoredJson,
} from '@bil/shared';

const PREFS_KEY = 'bil_monopoly_prefs_v1';
const LEGACY_AUDIO_KEY = 'bil:audio:v1';

function migrateLegacyAudio(prefs: Partial<UserPreferences>): Partial<UserPreferences> {
  if (prefs.audio) return prefs;
  const legacy = readStoredJson<Partial<AudioSettings>>(LEGACY_AUDIO_KEY);
  if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) return prefs;
  removeStoredKey(LEGACY_AUDIO_KEY);
  if (
    typeof legacy.sfxVolume !== 'number' ||
    typeof legacy.bgmVolume !== 'number' ||
    typeof legacy.sfxMuted !== 'boolean' ||
    typeof legacy.bgmMuted !== 'boolean'
  ) {
    return prefs;
  }
  return {
    ...prefs,
    audio: {
      sfxVolume: legacy.sfxVolume,
      bgmVolume: legacy.bgmVolume,
      sfxMuted: legacy.sfxMuted,
      bgmMuted: legacy.bgmMuted,
    },
  };
}

/** Load persisted user preferences from localStorage, falling back to an empty object on error. */
export function loadUserPreferences(): Partial<UserPreferences> {
  const parsed = readStoredJson<unknown>(PREFS_KEY);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return migrateLegacyAudio({});
  }
  return migrateLegacyAudio(parsed as Partial<UserPreferences>);
}

/** Persist user preferences to localStorage, ignoring storage quota or availability errors. */
export function saveUserPreferences(prefs: UserPreferences): void {
  writeStoredJson(PREFS_KEY, prefs);
}

/** Merge and persist a partial preferences patch without overwriting unrelated stored fields. */
export function updateUserPreferences(patch: Partial<UserPreferences>): void {
  writeStoredJson(PREFS_KEY, { ...loadUserPreferences(), ...patch });
}
