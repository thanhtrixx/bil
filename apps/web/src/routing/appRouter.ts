import { RoomCodeSchema } from '@bil/game-core';
import { useCallback, useEffect, useState } from 'react';

/** Parsed client-side navigation route for the BIL multi-game portal shell. */
export type AppRoute =
  | { kind: 'portal' }
  | { kind: 'game'; gameId: string; roomCode?: string }
  | { kind: 'room'; roomCode: string };

const GAME_PATH_REGEX = /^\/games\/([a-z0-9-]+)\/?$/;
const ROOM_PATH_REGEX = /^\/room\/([^/]+)\/?$/;

function parseValidRoomCode(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const upper = raw.trim().toUpperCase();
  return RoomCodeSchema.safeParse(upper).success ? upper : undefined;
}

/** Parse a URL pathname and search string into a typed AppRoute. */
export function parseAppRoute(pathname: string, search: string): AppRoute {
  const queryRoom = parseValidRoomCode(new URLSearchParams(search).get('room'));
  const gameMatch = GAME_PATH_REGEX.exec(pathname);
  if (gameMatch?.[1]) {
    return queryRoom
      ? { kind: 'game', gameId: gameMatch[1], roomCode: queryRoom }
      : { kind: 'game', gameId: gameMatch[1] };
  }

  const roomMatch = ROOM_PATH_REGEX.exec(pathname);
  if (roomMatch?.[1]) {
    const pathRoom = parseValidRoomCode(roomMatch[1]);
    if (pathRoom) return { kind: 'room', roomCode: pathRoom };
  }

  if ((pathname === '/' || pathname === '') && queryRoom) {
    return { kind: 'room', roomCode: queryRoom };
  }

  return { kind: 'portal' };
}

/** Serialize an AppRoute back into a relative browser URL path and query string. */
export function buildRouteUrl(route: AppRoute): string {
  switch (route.kind) {
    case 'portal':
      return '/';
    case 'room':
      return `/room/${route.roomCode.trim().toUpperCase()}`;
    case 'game':
      return route.roomCode
        ? `/games/${route.gameId}?room=${route.roomCode.trim().toUpperCase()}`
        : `/games/${route.gameId}`;
  }
}

function readWindowRoute(): AppRoute {
  if (typeof window === 'undefined') return { kind: 'portal' };
  return parseAppRoute(window.location.pathname, window.location.search);
}

/** React hook tracking the current AppRoute with History API navigation and popstate sync. */
export function useAppRoute(): {
  route: AppRoute;
  navigate: (nextRoute: AppRoute, replace?: boolean) => void;
} {
  const [route, setRoute] = useState<AppRoute>(() => readWindowRoute());

  useEffect(() => {
    const onPopState = () => setRoute(readWindowRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, replace = false) => {
    const nextUrl = buildRouteUrl(nextRoute);
    if (typeof window !== 'undefined') {
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== nextUrl) {
        if (replace) window.history.replaceState(null, '', nextUrl);
        else window.history.pushState(null, '', nextUrl);
      }
    }
    setRoute(nextRoute);
  }, []);

  return { route, navigate };
}
