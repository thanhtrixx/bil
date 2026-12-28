import { type GameState, getBoardConfig, type Language } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { type ReactNode, useState } from 'react';
import { useT } from '../i18n/translations';
import { GameButton, GameIcon } from '../primitives';
import { ModalDialog } from './ModalDialog';

interface RulesModalProps {
  open: boolean;
  gameState: GameState;
  language: Language;
  onClose: () => void;
}

type RulesTab = 'basics' | 'building' | 'auctionJail' | 'houseRules' | 'controls';

function RulesBulletList({ items }: { items: ReadonlyArray<{ title: string; body: string }> }) {
  return (
    <div className="space-y-2.5">
      {items.map((item) => (
        <div
          key={item.title}
          className="game-panel-inset rounded-xl border border-amber-400/18 p-3.5"
        >
          <h3 className="game-font-display text-sm font-bold text-amber-300">{item.title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-amber-100/80">{item.body}</p>
        </div>
      ))}
    </div>
  );
}

function RuleStatusRow({
  label,
  enabled,
  extra,
  onText,
  offText,
}: {
  label: string;
  enabled: boolean;
  extra?: string;
  onText: string;
  offText: string;
}) {
  return (
    <div className="game-panel-inset flex items-center justify-between gap-3 rounded-xl border border-amber-400/15 px-3.5 py-2.5">
      <div className="text-xs font-medium text-amber-50">
        {label}
        {extra && <span className="ml-2 text-amber-200/65">({extra})</span>}
      </div>
      <span
        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide ${
          enabled
            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            : 'border-amber-400/15 bg-[#120d0a] text-amber-200/50'
        }`}
      >
        {enabled ? onText : offText}
      </span>
    </div>
  );
}

function BoardParamCard({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: ReactNode;
  valueClass: string;
}) {
  return (
    <div className="rounded-lg border border-amber-400/15 bg-[#140f0c]/85 p-2.5">
      <div className="text-[11px] text-amber-200/65">{label}</div>
      <div className={`game-font-display mt-0.5 font-extrabold tabular-nums ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}

/** Tabbed bilingual Monopoly rules, active house-rules summary, and keyboard shortcut guide modal. */
export function RulesModal({ open, gameState, language, onClose }: RulesModalProps) {
  const t = useT(language);
  const [activeTab, setActiveTab] = useState<RulesTab>('basics');
  const board = getBoardConfig(gameState.mapId);
  const hr = gameState.houseRules;

  const tabs: Array<{ id: RulesTab; label: string }> = [
    { id: 'basics', label: t.rulesTabBasics },
    { id: 'building', label: t.rulesTabBuilding },
    { id: 'auctionJail', label: t.rulesTabAuctionJail },
    { id: 'houseRules', label: t.rulesTabHouseRules },
    { id: 'controls', label: t.rulesTabControls },
  ];

  const boardParams = [
    {
      label: t.rulesStartingCash,
      value: formatMoney(board.startingCash, board.currencySymbol),
      valueClass: 'text-emerald-300',
    },
    {
      label: t.rulesGoSalary,
      value: formatMoney(board.goSalary, board.currencySymbol),
      valueClass: 'text-amber-300',
    },
    {
      label: t.rulesJailFine,
      value: formatMoney(board.jailFine, board.currencySymbol),
      valueClass: 'text-rose-300',
    },
    {
      label: t.rulesBankSupplyLimit,
      value: (
        <span className="inline-flex items-center gap-1.5">
          <GameIcon name="house" className="h-3.5 w-3.5 text-emerald-400" />
          {board.bankHouses} /
          <GameIcon name="hotel" className="h-3.5 w-3.5 text-rose-400" />
          {board.bankHotels}
        </span>
      ),
      valueClass: 'text-amber-50',
    },
  ];

  return (
    <ModalDialog open={open} title={t.rules} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="mb-4 flex flex-wrap gap-1.5 border-b border-amber-400/20 pb-3">
        {tabs.map((tab) => (
          <GameButton
            key={tab.id}
            variant={activeTab === tab.id ? 'gold' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </GameButton>
        ))}
      </div>

      {activeTab === 'basics' && <RulesBulletList items={t.rulesBasicsBullets} />}
      {activeTab === 'building' && <RulesBulletList items={t.rulesBuildingBullets} />}
      {activeTab === 'auctionJail' && <RulesBulletList items={t.rulesAuctionJailBullets} />}

      {activeTab === 'houseRules' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <RuleStatusRow
              label={t.fastMode}
              enabled={hr.fastMode}
              onText={t.rulesHouseRulesStatusOn}
              offText={t.rulesHouseRulesStatusOff}
            />
            <RuleStatusRow
              label={t.freeParkingJackpot}
              enabled={hr.freeParkingJackpot}
              onText={t.rulesHouseRulesStatusOn}
              offText={t.rulesHouseRulesStatusOff}
            />
            <RuleStatusRow
              label={t.doubleGoOnExactLand}
              enabled={hr.doubleGoOnExactLand}
              onText={t.rulesHouseRulesStatusOn}
              offText={t.rulesHouseRulesStatusOff}
            />
            <RuleStatusRow
              label={t.maxTurnsLabel}
              enabled={hr.maxTurns !== null}
              extra={
                hr.maxTurns !== null ? `${hr.maxTurns} ${t.maxTurnsCount}` : t.maxTurnsUnlimited
              }
              onText={t.rulesHouseRulesStatusOn}
              offText={t.rulesHouseRulesStatusOff}
            />
          </div>

          <div className="game-panel-inset rounded-xl border border-amber-400/20 p-3.5">
            <h3 className="mb-2.5 text-[11px] font-bold tracking-[0.14em] text-amber-300/80 uppercase">
              {t.rulesHouseRulesBoardParams} — {board.name[language]}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              {boardParams.map((param) => (
                <BoardParamCard
                  key={param.label}
                  label={param.label}
                  value={param.value}
                  valueClass={param.valueClass}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'controls' && (
        <div className="space-y-4">
          <div className="game-panel-inset rounded-xl border border-amber-400/18 p-3.5">
            <h3 className="game-font-display mb-2 text-sm font-bold text-amber-300">
              {t.rulesControlsMouseTitle}
            </h3>
            <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-amber-100/80">
              {t.rulesControlsMouseBullets.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          <div className="game-panel-inset rounded-xl border border-amber-400/18 p-3.5">
            <h3 className="game-font-display mb-2.5 text-sm font-bold text-amber-300">
              {t.rulesControlsKeysTitle}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {t.rulesControlsKeys.map((shortcut) => (
                <div
                  key={shortcut.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/15 bg-[#140f0c]/85 px-3 py-2 text-xs"
                >
                  <span className="text-amber-100/85">{shortcut.desc}</span>
                  <kbd className="rounded border border-amber-400/40 border-b-2 border-b-amber-900 bg-[#2a1f18] px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                    {shortcut.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
