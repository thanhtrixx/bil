import { soundEngine } from '@bil/audio';
import { RoomCodeSchema } from '@bil/game-core';
import type { GuestProfile } from '@bil/shared';
import { PortalScreen, UI_COPY } from '@bil/ui';
import {
  type ComponentType,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppErrorBoundary } from './_internal/AppErrorBoundary';
import { PLAYABLE_GAME_IDS, PORTAL_GAME_CATALOG } from './_internal/gameCatalog';
import { RemoteGameSession } from './net/remoteSession';
import { useAppRoute } from './routing/appRouter';
import { loadGuestProfile, saveGuestProfile } from './store/guestProfileManager';
import { loadUserPreferences, updateUserPreferences } from './store/preferencesManager';

interface LazyGameProps {
  initialRoomCode?: string;
  guestProfile?: GuestProfile;
  onBackToPortal?: () => void;
}

const LAZY_GAMES: Record<string, ComponentType<LazyGameProps>> = {
  monopoly: lazy(() => import('./games/monopoly/MonopolyGameApp')),
  uno: lazy(() => import('./games/uno/UnoGameApp')),
  'bau-cua': lazy(() => import('./games/bau-cua/BauCuaGameApp')),
  'lo-to': lazy(() => import('./games/lo-to/LoToGameApp')),
  'tien-len': lazy(() => import('./games/tien-len/TienLenGameApp')),
  'xi-dach': lazy(() => import('./games/xi-dach/XiDachGameApp')),
};

const PORTAL_ROOM_ERRORS = {
  vi: {
    invalidRoom: 'Mã phòng không hợp lệ (gồm 6 ký tự chữ/số).',
    unsupportedGame: 'Trò chơi trong phòng này chưa sẵn sàng.',
    roomNotFound: 'Không tìm thấy phòng hoặc không thể kết nối máy chủ.',
  },
  en: {
    invalidRoom: 'Invalid room code (must be 6 valid characters).',
    unsupportedGame: 'The game in this room is not playable yet.',
    roomNotFound: 'Room not found or unable to reach the server.',
  },
} as const;

const playPortalUiSound = (id: 'uiClick' | 'panelOpen') => {
  soundEngine.play(id);
};

function loadInitialPortalMuted(): boolean {
  const savedAudio = loadUserPreferences().audio;
  if (savedAudio) {
    soundEngine.setSfxVolume(savedAudio.sfxVolume);
    soundEngine.setBgmVolume(savedAudio.bgmVolume);
    soundEngine.setSfxMuted(savedAudio.sfxMuted);
    soundEngine.setBgmMuted(savedAudio.bgmMuted);
  }
  return soundEngine.getAudioSettings().sfxMuted;
}

async function resolvePlayableRoom(
  code: string,
  language: 'vi' | 'en',
): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  const copy = PORTAL_ROOM_ERRORS[language];
  try {
    const preview = await new RemoteGameSession().getRoomPreview(code);
    if (PLAYABLE_GAME_IDS.has(preview.gameId)) {
      return { ok: true, gameId: preview.gameId };
    }
    return { ok: false, error: copy.unsupportedGame };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error && err.message ? err.message : copy.roomNotFound,
    };
  }
}

function PortalLoadingFallback({ language }: { language: 'vi' | 'en' }) {
  return (
    <div className="flex h-dvh w-dvw flex-col items-center justify-center bg-[#16110e] p-6 text-center text-amber-100">
      <div className="game-panel flex items-center gap-3 rounded-2xl px-5 py-3.5 text-sm font-bold">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-amber-400" />
        <span>{UI_COPY[language].portalLoading}</span>
      </div>
    </div>
  );
}

/** Root multi-game portal shell that lazily loads individual games on demand. */
export function App() {
  const { route, navigate } = useAppRoute();
  const [guestProfile, setGuestProfile] = useState<GuestProfile>(() => loadGuestProfile());
  const [language, setLanguage] = useState<'vi' | 'en'>(
    () => loadUserPreferences().language ?? 'vi',
  );
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => loadInitialPortalMuted());
  const [roomError, setRoomError] = useState<string | null>(null);
  const [joiningRoom, setJoiningRoom] = useState(false);

  const languageRef = useRef(language);
  languageRef.current = language;

  const handleChangeLanguage = useCallback((next: 'vi' | 'en') => {
    setLanguage(next);
    updateUserPreferences({ language: next });
  }, []);

  const handleToggleMute = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      updateUserPreferences({ audio: soundEngine.getAudioSettings() });
      return next;
    });
  }, []);

  const handleUpdateGuestProfile = useCallback(
    (patch: Partial<Pick<GuestProfile, 'name' | 'avatar' | 'color'>>) => {
      setGuestProfile((prev) => saveGuestProfile({ ...prev, ...patch }));
    },
    [],
  );

  const handleSelectGame = useCallback(
    (gameId: string) => {
      if (!PLAYABLE_GAME_IDS.has(gameId)) return;
      setRoomError(null);
      navigate({ kind: 'game', gameId });
    },
    [navigate],
  );

  const handleJoinRoomCode = useCallback(
    (rawCode: string) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!RoomCodeSchema.safeParse(normalized).success) {
        setRoomError(PORTAL_ROOM_ERRORS[languageRef.current].invalidRoom);
        return;
      }
      setRoomError(null);
      setJoiningRoom(true);
      void resolvePlayableRoom(normalized, languageRef.current).then((res) => {
        setJoiningRoom(false);
        if (res.ok) {
          navigate({ kind: 'game', gameId: res.gameId, roomCode: normalized });
        } else {
          setRoomError(res.error);
        }
      });
    },
    [navigate],
  );

  useEffect(() => {
    if (route.kind !== 'room') return;
    let cancelled = false;
    setRoomError(null);
    setJoiningRoom(true);
    void resolvePlayableRoom(route.roomCode, languageRef.current).then((res) => {
      if (cancelled) return;
      setJoiningRoom(false);
      if (res.ok) {
        navigate({ kind: 'game', gameId: res.gameId, roomCode: route.roomCode }, true);
      } else {
        setRoomError(res.error);
        navigate({ kind: 'portal' }, true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [route, navigate]);

  const ActiveGameComponent =
    route.kind === 'game' && PLAYABLE_GAME_IDS.has(route.gameId)
      ? (LAZY_GAMES[route.gameId] ?? null)
      : null;

  return (
    <AppErrorBoundary>
      {ActiveGameComponent && route.kind === 'game' ? (
        <Suspense fallback={<PortalLoadingFallback language={language} />}>
          <ActiveGameComponent
            initialRoomCode={route.roomCode}
            guestProfile={guestProfile}
            onBackToPortal={() => navigate({ kind: 'portal' })}
          />
        </Suspense>
      ) : (
        <PortalScreen
          language={language}
          guestProfile={guestProfile}
          games={PORTAL_GAME_CATALOG}
          sfxMuted={sfxMuted}
          roomError={roomError}
          joiningRoom={joiningRoom}
          onSelectGame={handleSelectGame}
          onJoinRoomCode={handleJoinRoomCode}
          onUpdateGuestProfile={handleUpdateGuestProfile}
          onChangeLanguage={handleChangeLanguage}
          onToggleMute={handleToggleMute}
          onUiSound={playPortalUiSound}
        />
      )}
    </AppErrorBoundary>
  );
}
