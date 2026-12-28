import type { Language, PropertyOwnership, TileConfig } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { translateRuleReason, useT } from '../../i18n/translations';
import { GameButton, GameIcon } from '../../primitives';
import type { CommandDispatch, PropertyActionChecks } from './propertyActions';

export interface PropertyActionButtonsProps {
  tile: TileConfig;
  tileIndex: number;
  own: PropertyOwnership | undefined;
  playerId: string;
  checks: PropertyActionChecks;
  currencySymbol: string;
  language: Language;
  onDispatch: CommandDispatch;
  withTestIds?: boolean;
  buttonClassName?: string;
  showMortgageIcons?: boolean;
  prefixBuildPlus?: boolean;
}

function StreetHouseButtons({
  houseCost,
  houses,
  tileIndex,
  playerId,
  checks,
  currencySymbol,
  language,
  onDispatch,
  withTestIds,
  buttonClassName,
  prefixBuildPlus,
}: {
  houseCost: number;
  houses: number;
  tileIndex: number;
  playerId: string;
  checks: PropertyActionChecks;
  currencySymbol: string;
  language: Language;
  onDispatch: CommandDispatch;
  withTestIds: boolean;
  buttonClassName: string;
  prefixBuildPlus: boolean;
}) {
  const t = useT(language);
  return (
    <>
      {houses < 5 && (
        <GameButton
          variant="emerald"
          size="sm"
          data-testid={withTestIds ? `build-tile-${tileIndex}` : undefined}
          disabled={!checks.buildCheck.ok}
          title={translateRuleReason(checks.buildCheck.reason, language)}
          onClick={() => onDispatch({ type: 'BUILD_HOUSE', playerId, tileIndex })}
          className={buttonClassName}
        >
          <GameIcon name={houses === 4 ? 'hotel' : 'house'} className="h-3.5 w-3.5" />
          <span>
            {prefixBuildPlus ? '+ ' : ''}
            {houses === 4 ? t.upgradeHotel : t.buildHouse} ({formatMoney(houseCost, currencySymbol)}
            )
          </span>
        </GameButton>
      )}
      {houses > 0 && (
        <GameButton
          variant="gold"
          size="sm"
          data-testid={withTestIds ? `sell-tile-${tileIndex}` : undefined}
          disabled={!checks.sellCheck.ok}
          title={translateRuleReason(checks.sellCheck.reason, language)}
          onClick={() => onDispatch({ type: 'SELL_HOUSE', playerId, tileIndex })}
          className={buttonClassName}
        >
          <span>
            − {t.sellHouse} (+{formatMoney(Math.floor(houseCost / 2), currencySymbol)})
          </span>
        </GameButton>
      )}
    </>
  );
}

function PropertyMortgageActionButton({
  mortgaged,
  tileIndex,
  playerId,
  checks,
  currencySymbol,
  language,
  onDispatch,
  withTestIds,
  buttonClassName,
  showMortgageIcons,
}: {
  mortgaged: boolean;
  tileIndex: number;
  playerId: string;
  checks: PropertyActionChecks;
  currencySymbol: string;
  language: Language;
  onDispatch: CommandDispatch;
  withTestIds: boolean;
  buttonClassName: string;
  showMortgageIcons: boolean;
}) {
  const t = useT(language);
  if (!mortgaged) {
    return (
      <GameButton
        variant="wood"
        size="sm"
        data-testid={withTestIds ? `mortgage-tile-${tileIndex}` : undefined}
        disabled={!checks.mortCheck.ok}
        title={translateRuleReason(checks.mortCheck.reason, language)}
        onClick={() => onDispatch({ type: 'MORTGAGE_PROPERTY', playerId, tileIndex })}
        className={buttonClassName}
      >
        {showMortgageIcons && <GameIcon name="bank" className="h-3.5 w-3.5" />}
        <span>
          {t.mortgage} (+{formatMoney(checks.mortgageVal, currencySymbol)})
        </span>
      </GameButton>
    );
  }
  return (
    <GameButton
      variant="sky"
      size="sm"
      data-testid={withTestIds ? `unmortgage-tile-${tileIndex}` : undefined}
      disabled={!checks.unmortCheck.ok}
      title={translateRuleReason(checks.unmortCheck.reason, language)}
      onClick={() => onDispatch({ type: 'UNMORTGAGE_PROPERTY', playerId, tileIndex })}
      className={buttonClassName}
    >
      {showMortgageIcons && <GameIcon name="sparkle" className="h-3.5 w-3.5" />}
      <span>
        {t.unmortgage} (−{formatMoney(checks.unmortgageCost, currencySymbol)})
      </span>
    </GameButton>
  );
}

/** Shared build, sell, mortgage, and unmortgage action buttons for a single property tile. */
export function PropertyActionButtons({
  tile,
  tileIndex,
  own,
  playerId,
  checks,
  currencySymbol,
  language,
  onDispatch,
  withTestIds = false,
  buttonClassName = 'tabular-nums',
  showMortgageIcons = false,
  prefixBuildPlus = false,
}: PropertyActionButtonsProps) {
  const houses = own?.houses ?? 0;
  const mortgaged = own?.mortgaged ?? false;

  return (
    <>
      {tile.kind === 'street' && (
        <StreetHouseButtons
          houseCost={tile.houseCost}
          houses={houses}
          tileIndex={tileIndex}
          playerId={playerId}
          checks={checks}
          currencySymbol={currencySymbol}
          language={language}
          onDispatch={onDispatch}
          withTestIds={withTestIds}
          buttonClassName={buttonClassName}
          prefixBuildPlus={prefixBuildPlus}
        />
      )}
      <PropertyMortgageActionButton
        mortgaged={mortgaged}
        tileIndex={tileIndex}
        playerId={playerId}
        checks={checks}
        currencySymbol={currencySymbol}
        language={language}
        onDispatch={onDispatch}
        withTestIds={withTestIds}
        buttonClassName={buttonClassName}
        showMortgageIcons={showMortgageIcons}
      />
    </>
  );
}
