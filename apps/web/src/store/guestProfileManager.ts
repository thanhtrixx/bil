import {
  type GuestProfile,
  PLAYER_COLORS,
  readStoredJson,
  TOKEN_KINDS,
  type TokenKind,
  writeStoredJson,
} from '@bil/shared';

const GUEST_PROFILE_KEY = 'bil_guest_profile_v1';
const MAX_NAME_LENGTH = 24;
const TOKEN_KIND_LOOKUP: ReadonlySet<string> = new Set(TOKEN_KINDS);

function toValidTokenKind(value: unknown): TokenKind {
  return typeof value === 'string' && TOKEN_KIND_LOOKUP.has(value)
    ? (value as TokenKind)
    : 'tophat';
}

function isPersistedGuestProfile(value: unknown): value is GuestProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const hasId = typeof candidate.id === 'string' && candidate.id.trim().length > 0;
  const hasName = typeof candidate.name === 'string' && candidate.name.trim().length > 0;
  const hasAvatar = typeof candidate.avatar === 'string' && TOKEN_KIND_LOOKUP.has(candidate.avatar);
  const hasColor = typeof candidate.color === 'string' && candidate.color.trim().length > 0;
  return hasId && hasName && hasAvatar && hasColor;
}

/** Load the persisted GuestProfile from localStorage, creating and saving a default if missing or invalid. */
export function loadGuestProfile(): GuestProfile {
  const stored = readStoredJson<unknown>(GUEST_PROFILE_KEY);
  if (isPersistedGuestProfile(stored)) {
    return {
      id: stored.id,
      name: stored.name.trim().slice(0, MAX_NAME_LENGTH),
      avatar: stored.avatar,
      color: stored.color.trim(),
    };
  }
  const fallback: GuestProfile = {
    id: crypto.randomUUID(),
    name: 'Minh',
    avatar: 'tophat',
    color: PLAYER_COLORS[0],
  };
  writeStoredJson(GUEST_PROFILE_KEY, fallback);
  return fallback;
}

/** Normalize and persist a GuestProfile to localStorage, returning the saved profile. */
export function saveGuestProfile(profile: GuestProfile): GuestProfile {
  const trimmedName = profile.name.trim().slice(0, MAX_NAME_LENGTH);
  const trimmedColor = profile.color.trim();
  const normalized: GuestProfile = {
    id: profile.id.trim() || crypto.randomUUID(),
    name: trimmedName || 'Player',
    avatar: toValidTokenKind(profile.avatar),
    color: trimmedColor || PLAYER_COLORS[0],
  };
  writeStoredJson(GUEST_PROFILE_KEY, normalized);
  return normalized;
}
