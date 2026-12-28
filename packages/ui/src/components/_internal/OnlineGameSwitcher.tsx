import type { Language } from '@bil/engine';
import { useT } from '../../i18n/translations';
import type { OnlineLobbyProps } from '../../types';

/** Props for the compact host game switcher rendered inside online room settings. */
export interface OnlineGameSwitcherProps {
  language: Language;
  isHost: boolean;
  availableGames?: OnlineLobbyProps['availableGames'];
  onSwitchGame?: OnlineLobbyProps['onSwitchGame'];
  onClickSound?: () => void;
}

/** Compact select control allowing the online room host to switch between platform games. */
export function OnlineGameSwitcher({
  language,
  isHost,
  availableGames,
  onSwitchGame,
  onClickSound,
}: OnlineGameSwitcherProps) {
  const t = useT(language);
  if (!availableGames || availableGames.length <= 1 || !onSwitchGame) return null;
  const defaultGameId =
    availableGames.find((g) => g.id === 'monopoly')?.id ?? availableGames[0]?.id;

  return (
    <label className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-bold text-amber-200/85">{t.switchGameLabel}</span>
      <select
        data-testid="online-switch-game-select"
        defaultValue={defaultGameId}
        disabled={!isHost}
        onChange={(e) => {
          onClickSound?.();
          onSwitchGame(e.target.value);
        }}
        className="rounded-lg border border-amber-400/25 bg-[#231912] px-2 py-1 text-xs font-semibold text-amber-100 outline-none focus:border-amber-400/70 disabled:opacity-55"
      >
        {availableGames.map((game) => (
          <option key={game.id} value={game.id}>
            {game.label}
          </option>
        ))}
      </select>
    </label>
  );
}
