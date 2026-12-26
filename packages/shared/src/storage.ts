function getLocalStorage(): Storage | null {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  return window.localStorage;
}

/** Safely read and parse a JSON value from localStorage, returning null when missing, unavailable, or invalid. */
export function readStoredJson<T>(key: string): T | null {
  try {
    const storage = getLocalStorage();
    if (!storage) return null;
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Safely serialize and write a value to localStorage, ignoring availability and quota errors. */
export function writeStoredJson(key: string, value: unknown): void {
  try {
    const storage = getLocalStorage();
    if (!storage) return;
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors in private/headless/SSR environments
  }
}

/** Safely remove a key from localStorage, ignoring availability errors. */
export function removeStoredKey(key: string): void {
  try {
    const storage = getLocalStorage();
    if (!storage) return;
    storage.removeItem(key);
  } catch {
    // Ignore storage errors in private/headless/SSR environments
  }
}
