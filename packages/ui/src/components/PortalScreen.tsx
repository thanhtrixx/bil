import { useState } from 'react';
import { useT } from '../i18n/translations';
import type { PortalGameCategory, PortalGameEntry, PortalScreenProps } from '../types';
import {
  GuestProfileEditor,
  PortalGameCard,
  PortalHeader,
  PortalQuickJoinBar,
} from './_internal/PortalParts';

const CATEGORY_ORDER: readonly PortalGameCategory[] = [
  'all',
  'featured',
  'tet',
  'card',
  'strategy',
];

const CATEGORY_LABEL_KEYS: Record<
  PortalGameCategory,
  'portalCatAll' | 'portalCatFeatured' | 'portalCatTet' | 'portalCatCard' | 'portalCatStrategy'
> = {
  all: 'portalCatAll',
  featured: 'portalCatFeatured',
  tet: 'portalCatTet',
  card: 'portalCatCard',
  strategy: 'portalCatStrategy',
};

/** Filter portal game entries by category, returning all entries when category is 'all'. */
export function filterPortalGames(
  games: readonly PortalGameEntry[],
  category: PortalGameCategory,
): PortalGameEntry[] {
  if (category === 'all') return [...games];
  return games.filter((game) => game.categories.includes(category));
}

/** Multi-game BIL hub screen featuring guest profile customization, quick-join, and catalog grid. */
export function PortalScreen({
  language,
  guestProfile,
  games,
  sfxMuted,
  roomError,
  joiningRoom = false,
  onSelectGame,
  onJoinRoomCode,
  onUpdateGuestProfile,
  onChangeLanguage,
  onToggleMute,
  onUiSound,
}: PortalScreenProps) {
  const t = useT(language);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<PortalGameCategory>('all');

  const visibleGames = filterPortalGames(games, activeCategory);
  const playClick = () => onUiSound?.('uiClick');

  const handleToggleProfile = () => {
    onUiSound?.('panelOpen');
    setProfileOpen((open) => !open);
  };

  return (
    <div className="min-h-dvh w-full bg-[radial-gradient(circle_at_top,#2a1e16_0%,#16110e_52%,#0e0a08_100%)] p-3 text-amber-50 sm:p-6">
      <div className="game-panel mx-auto w-full max-w-5xl rounded-3xl bg-[linear-gradient(180deg,rgba(39,30,24,0.9)_0%,rgba(22,17,14,0.94)_100%)] p-4 sm:p-6">
        <PortalHeader
          language={language}
          guestProfile={guestProfile}
          sfxMuted={sfxMuted}
          profileOpen={profileOpen}
          onToggleProfile={handleToggleProfile}
          onChangeLanguage={onChangeLanguage}
          onToggleMute={onToggleMute}
          onClickSound={playClick}
        />

        {profileOpen && (
          <GuestProfileEditor
            language={language}
            guestProfile={guestProfile}
            onSave={(patch) => {
              onUpdateGuestProfile(patch);
              setProfileOpen(false);
            }}
            onCancel={() => setProfileOpen(false)}
            onClickSound={playClick}
          />
        )}

        <main className="mt-2">
          <PortalQuickJoinBar
            language={language}
            roomError={roomError}
            joiningRoom={joiningRoom}
            onJoinRoomCode={onJoinRoomCode}
            onClickSound={playClick}
          />

          <fieldset className="mt-5 flex flex-wrap items-center gap-2 border-0 p-0">
            <legend className="sr-only">{t.portalCatAll}</legend>
            {CATEGORY_ORDER.map((category) => {
              const active = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  data-testid={`portal-cat-${category}`}
                  aria-pressed={active}
                  onClick={() => {
                    playClick();
                    setActiveCategory(category);
                  }}
                  className={`game-font-display min-h-9 cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                    active
                      ? 'border-amber-300/80 bg-gradient-to-b from-amber-300 to-amber-500 text-[#211506] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_6px_rgba(0,0,0,0.4)]'
                      : 'border-amber-400/20 bg-[#120d0a]/75 text-amber-100/80 hover:border-amber-300/45 hover:text-amber-50'
                  }`}
                >
                  {t[CATEGORY_LABEL_KEYS[category]]}
                </button>
              );
            })}
          </fieldset>

          <ul className="mt-4 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {visibleGames.map((game) => (
              <li key={game.id} className="min-w-0">
                <PortalGameCard
                  game={game}
                  language={language}
                  onSelectGame={onSelectGame}
                  onClickSound={playClick}
                />
              </li>
            ))}
          </ul>
        </main>
      </div>
    </div>
  );
}
