import type { UserPreferences } from '@bil/shared';

const PREFS_KEY = 'bil_monopoly_prefs_v1';

/** Load persisted user preferences from localStorage, falling back to an empty object on error. */
export function loadUserPreferences(): Partial<UserPreferences> {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return {};
    }
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Partial<UserPreferences>;
  } catch {
    return {};
  }
}

/** Persist user preferences to localStorage, ignoring storage quota or availability errors. */
export function saveUserPreferences(prefs: UserPreferences): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in private/headless environments
  }
}
