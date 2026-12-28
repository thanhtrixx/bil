import { UNO_COLORS, type UnoColor } from '@bil/game-uno';
import { GameButton, UI_COPY } from '@bil/ui';
import { getUnoColorLabel, UNO_COLOR_STYLES } from './unoCardView';

type Language = 'vi' | 'en';

/** Modal overlay letting the active player choose the next color after playing a Wild card. */
export function WildColorPicker({
  language,
  onPick,
  onCancel,
}: {
  language: Language;
  onPick: (color: UnoColor) => void;
  onCancel: () => void;
}) {
  const t = UI_COPY[language];
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="animate-winner-pop w-full max-w-xs space-y-4 rounded-3xl border border-amber-300/45 bg-stone-950/95 p-5 text-center shadow-2xl">
        <h2 className="text-lg font-black text-amber-200">{t.unoChooseColor}</h2>
        <div className="grid grid-cols-2 gap-3">
          {UNO_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              data-testid={`uno-wild-color-${color}`}
              onClick={() => onPick(color)}
              className={`cursor-pointer rounded-2xl border-2 px-4 py-3 text-sm font-black shadow-lg transition hover:scale-105 ${UNO_COLOR_STYLES[color]}`}
            >
              {getUnoColorLabel(color, t)}
            </button>
          ))}
        </div>
        <GameButton variant="wood" size="sm" onClick={onCancel} className="w-full">
          {t.cancel}
        </GameButton>
      </div>
    </div>
  );
}
