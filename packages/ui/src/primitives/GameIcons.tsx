import type { TokenKind } from '@bil/engine';
import type { ReactNode } from 'react';

/** Supported icon identifiers for the unified tabletop SVG icon set. */
export type GameIconName =
  | 'dice'
  | 'house'
  | 'hotel'
  | 'camera'
  | 'speed'
  | 'soundOn'
  | 'soundOff'
  | 'save'
  | 'folder'
  | 'settings'
  | 'scroll'
  | 'help'
  | 'home'
  | 'trade'
  | 'gavel'
  | 'trophy'
  | 'jail'
  | 'crown'
  | 'sparkle'
  | 'close'
  | 'bank'
  | 'ticket'
  | 'map'
  | 'check'
  | 'bolt'
  | 'users';

/** Props for rendering a tabletop UI icon. */
export interface GameIconProps {
  name: GameIconName;
  className?: string;
}

/** Props for rendering a player token emblem icon. */
export interface TokenIconProps {
  token: TokenKind;
  className?: string;
}

const ICON_RENDERERS: Record<GameIconName, () => ReactNode> = {
  dice: () => (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" strokeWidth="2" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="16" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="8" cy="16" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="16" cy="16" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  house: () => (
    <>
      <path d="M3 11.5L12 4l9 7.5" strokeWidth="2.1" />
      <path d="M5.5 10.5V20h13v-9.5" strokeWidth="2" fill="currentColor" fillOpacity="0.22" />
      <path d="M10 20v-4.5h4V20" strokeWidth="1.8" />
    </>
  ),
  hotel: () => (
    <>
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="2"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.22"
      />
      <path d="M8.5 8.5h2M13.5 8.5h2M8.5 12.5h2M13.5 12.5h2" strokeWidth="2" />
      <path d="M10 20v-3.5h4V20" strokeWidth="1.8" />
      <path d="M9 4V2.5h6V4" strokeWidth="1.8" />
    </>
  ),
  camera: () => (
    <>
      <path
        d="M3.5 8a2 2 0 0 1 2-2h2.2l1.4-2h5.8l1.4 2h2.2a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V8Z"
        strokeWidth="2"
      />
      <circle cx="12" cy="12.5" r="3.5" strokeWidth="2" />
    </>
  ),
  speed: () => (
    <>
      <path d="M4 16.5a8 8 0 1 1 16 0" strokeWidth="2" />
      <path d="M12 15.5l4.2-4.8" strokeWidth="2.2" />
      <circle cx="12" cy="16" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  soundOn: () => (
    <>
      <path
        d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4v-5Z"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" strokeWidth="2" />
      <path d="M18.2 6.2a8 8 0 0 1 0 11.6" strokeWidth="1.9" />
    </>
  ),
  soundOff: () => (
    <>
      <path
        d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4v-5Z"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="M16 9.5l5 5M21 9.5l-5 5" strokeWidth="2.1" />
    </>
  ),
  save: () => (
    <>
      <path
        d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4Z"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path d="M8 4v5h7V4" strokeWidth="1.8" />
      <rect x="8" y="13" width="8" height="7" rx="1" strokeWidth="1.8" />
    </>
  ),
  folder: () => (
    <path
      d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11Z"
      strokeWidth="2"
      fill="currentColor"
      fillOpacity="0.16"
    />
  ),
  settings: () => (
    <>
      <circle cx="12" cy="12" r="3.2" strokeWidth="2" />
      <path
        d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
        strokeWidth="2"
      />
    </>
  ),
  scroll: () => (
    <>
      <path
        d="M6 4h11a2 2 0 0 1 2 2v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2Z"
        strokeWidth="2"
      />
      <path d="M8.5 9h6M8.5 13h6M8.5 16.5h3.5" strokeWidth="1.8" />
    </>
  ),
  help: () => (
    <>
      <circle cx="12" cy="12" r="9" strokeWidth="2" />
      <path d="M9.4 9.2a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.1-2.6 3.7" strokeWidth="2" />
      <circle cx="12" cy="17.2" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  home: () => (
    <>
      <path d="M3 11.5L12 3.5l9 8" strokeWidth="2" />
      <path d="M6 9.5V20h4.5v-5h3v5H18V9.5" strokeWidth="2" />
    </>
  ),
  trade: () => (
    <>
      <path d="M4 8.5h14.5l-3-3" strokeWidth="2" />
      <path d="M20 15.5H5.5l3 3" strokeWidth="2" />
    </>
  ),
  gavel: () => (
    <>
      <path d="M10.5 5.5l8 8" strokeWidth="2.4" />
      <path d="M13 3l2.5 2.5-5 5L8 8Z" strokeWidth="1.9" fill="currentColor" fillOpacity="0.25" />
      <path
        d="M16 11l2.5 2.5-5 5L11 16Z"
        strokeWidth="1.9"
        fill="currentColor"
        fillOpacity="0.25"
      />
      <path d="M9.5 14.5L4 20" strokeWidth="2.2" />
      <path d="M3.5 21h9" strokeWidth="2" />
    </>
  ),
  trophy: () => (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" strokeWidth="2" fill="currentColor" fillOpacity="0.2" />
      <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" strokeWidth="1.9" />
      <path d="M12 14v4M8.5 20h7" strokeWidth="2" />
    </>
  ),
  jail: () => (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" strokeWidth="2" />
      <path d="M9 4v16M15 4v16M4 12h16" strokeWidth="1.9" />
    </>
  ),
  crown: () => (
    <path
      d="M3.5 17.5L5 7l4.5 4.2L12 5.5l2.5 5.7L19 7l1.5 10.5h-17Z"
      strokeWidth="2"
      fill="currentColor"
      fillOpacity="0.24"
    />
  ),
  sparkle: () => (
    <path
      d="M12 3l2.1 6.2L20.5 12l-6.4 2.8L12 21l-2.1-6.2L3.5 12l6.4-2.8L12 3Z"
      strokeWidth="1.9"
      fill="currentColor"
      fillOpacity="0.24"
    />
  ),
  close: () => <path d="M6 6l12 12M18 6L6 18" strokeWidth="2.3" />,
  bank: () => (
    <>
      <path d="M3.5 9.5L12 4l8.5 5.5H3.5Z" strokeWidth="2" fill="currentColor" fillOpacity="0.2" />
      <path d="M6 9.5v7.5M10 9.5v7.5M14 9.5v7.5M18 9.5v7.5" strokeWidth="2" />
      <path d="M3.5 19.5h17" strokeWidth="2.1" />
    </>
  ),
  ticket: () => (
    <>
      <path
        d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7Z"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="M10 8v2M10 14v2" strokeWidth="1.9" />
    </>
  ),
  map: () => (
    <>
      <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2v-13Z" strokeWidth="2" />
      <path d="M9 4.5v13M15 6.5v13" strokeWidth="1.8" />
    </>
  ),
  check: () => <path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth="2.5" />,
  bolt: () => (
    <path
      d="M13 2.5L4.5 13h6.5l-1 8.5L19.5 11H13V2.5Z"
      strokeWidth="2"
      fill="currentColor"
      fillOpacity="0.22"
    />
  ),
  users: () => (
    <>
      <circle cx="9" cy="8.5" r="3" strokeWidth="2" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" strokeWidth="2" />
      <circle cx="16.5" cy="9.5" r="2.3" strokeWidth="1.9" />
      <path d="M15.2 14.2a4.5 4.5 0 0 1 5.3 4.3" strokeWidth="1.9" />
    </>
  ),
};

const TOKEN_RENDERERS: Record<TokenKind, () => ReactNode> = {
  tophat: () => (
    <>
      <path
        d="M7 15V6.5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 17 6.5V15"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.24"
      />
      <path d="M7 13h10" strokeWidth="1.8" />
      <path d="M3.5 16.5h17" strokeWidth="2.4" />
    </>
  ),
  car: () => (
    <>
      <path
        d="M4.5 14l1.8-5h11.4l1.8 5v4h-15v-4Z"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.22"
      />
      <path d="M3.5 14h17" strokeWidth="1.8" />
      <circle cx="7.8" cy="18.2" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="16.2" cy="18.2" r="1.8" fill="currentColor" stroke="none" />
    </>
  ),
  ship: () => (
    <>
      <path d="M12 4.5v10" strokeWidth="2" />
      <path d="M12 5.5l6.5 6.5H12" strokeWidth="1.9" fill="currentColor" fillOpacity="0.24" />
      <path
        d="M3.5 14.5h17l-2.5 4.5H6l-2.5-4.5Z"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.18"
      />
    </>
  ),
  crown: () => ICON_RENDERERS.crown(),
  rocket: () => (
    <>
      <path
        d="M12 3.5c3.2 2.4 4.8 6.1 4.5 10.5l-4.5 2-4.5-2C7.2 9.6 8.8 5.9 12 3.5Z"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.22"
      />
      <circle cx="12" cy="10" r="1.5" fill="currentColor" stroke="none" />
      <path d="M7.5 14L4.5 17.5h4M16.5 14l3 3.5h-4M10.5 18.5L12 21l1.5-2.5" strokeWidth="1.8" />
    </>
  ),
  gem: () => (
    <>
      <path d="M7 5h10l4 5-9 10L3 10l4-5Z" strokeWidth="2" fill="currentColor" fillOpacity="0.22" />
      <path d="M3 10h18M8.5 5L7.5 10l4.5 10 4.5-10L15.5 5" strokeWidth="1.6" />
    </>
  ),
};

/** Render a crisp 24x24 tabletop UI icon with aria-hidden semantics. */
export function GameIcon({ name, className = 'h-4 w-4' }: GameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {ICON_RENDERERS[name]()}
    </svg>
  );
}

/** Render a crisp SVG emblem representing one of the 6 playable 3D board tokens. */
export function TokenIcon({ token, className = 'h-4 w-4' }: TokenIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {TOKEN_RENDERERS[token]()}
    </svg>
  );
}
