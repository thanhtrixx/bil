import type { Language, StreetTileConfig, TileConfig } from '@bil/engine';
import { formatMoney } from '@bil/shared';
import { type UI_COPY, useT } from '../../i18n/translations';
import { GameIcon } from '../../primitives';

type StationTileConfig = Extract<TileConfig, { kind: 'station' }>;

/** Display density variant for DeedRentPreview inside TitleDeedCard bodies. */
export type DeedRentPreviewVariant = 'full' | 'summary' | 'auction';

/** Props for rendering a tile's rent schedule or summary inside a TitleDeedCard. */
export interface DeedRentPreviewProps {
  tile: TileConfig;
  currencySymbol: string;
  language: Language;
  variant: DeedRentPreviewVariant;
}

const HOUSE_TIERS = [1, 2, 3, 4] as const;

type Copy = (typeof UI_COPY)[Language];

function StreetFullRows({
  tile,
  currencySymbol,
  t,
}: {
  tile: StreetTileConfig;
  currencySymbol: string;
  t: Copy;
}) {
  return (
    <div className="space-y-1 text-xs text-[#231b15]">
      <div className="flex items-center justify-between rounded-md bg-amber-900/10 px-2 py-0.5 font-bold">
        <span>{t.rentBase}</span>
        <span className="tabular-nums">{formatMoney(tile.rents[0], currencySymbol)}</span>
      </div>
      <div className="flex items-center justify-between px-2 py-0.5 font-semibold text-[#5c3d1e]">
        <span>{t.rentMonopoly}</span>
        <span className="tabular-nums">{formatMoney(tile.rents[0] * 2, currencySymbol)}</span>
      </div>
      {HOUSE_TIERS.map((count) => (
        <div key={count} className="flex items-center justify-between px-2 py-0.5">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="inline-flex items-center gap-0.5 text-emerald-700">
              {HOUSE_TIERS.slice(0, count).map((pip) => (
                <GameIcon key={pip} name="house" className="h-3 w-3" />
              ))}
            </span>
            <span className="text-[11px] text-[#4b3828]">
              {count} {t.housesLeft}
            </span>
          </span>
          <span className="font-bold tabular-nums">
            {formatMoney(tile.rents[count], currencySymbol)}
          </span>
        </div>
      ))}
      <div className="flex items-center justify-between rounded-md border border-rose-800/20 bg-rose-900/10 px-2 py-0.5 font-bold text-rose-900">
        <span className="flex items-center gap-1.5">
          <GameIcon name="hotel" className="h-3.5 w-3.5 text-rose-700" />
          <span>{t.hotel}</span>
        </span>
        <span className="tabular-nums">{formatMoney(tile.rents[5], currencySymbol)}</span>
      </div>
      <div className="mt-1 flex items-center justify-between border-t border-[#231b15]/20 px-2 pt-1.5 text-[11px] font-semibold text-[#4b3828]">
        <span className="flex items-center gap-1">
          <GameIcon name="house" className="h-3 w-3 text-emerald-800" />
          {t.houseCost}
        </span>
        <span className="font-extrabold text-[#231b15] tabular-nums">
          {formatMoney(tile.houseCost, currencySymbol)}
        </span>
      </div>
    </div>
  );
}

const COMPACT_STYLES = {
  auction: {
    container: 'space-y-0.5 text-[11px] text-[#3a2c22] tabular-nums',
    rows: [
      'flex justify-between font-semibold',
      'flex justify-between text-[#5c4838]',
      'flex justify-between font-bold text-rose-800',
    ],
    label: undefined,
    values: [undefined, undefined, undefined],
  },
  summary: {
    container: 'space-y-1 text-xs',
    rows: [
      'flex items-center justify-between border-b border-[#231b15]/12 pb-1',
      'flex items-center justify-between border-b border-[#231b15]/12 pb-1',
      'flex items-center justify-between text-[11px]',
    ],
    label: 'text-[#5c4938]',
    values: ['font-bold tabular-nums', 'font-bold tabular-nums', 'font-semibold tabular-nums'],
  },
} as const;

function StreetCompactRows({
  tile,
  currencySymbol,
  t,
  variant,
}: {
  tile: StreetTileConfig;
  currencySymbol: string;
  t: Copy;
  variant: 'summary' | 'auction';
}) {
  const style = COMPACT_STYLES[variant];
  const third =
    variant === 'auction'
      ? { id: 'third', label: t.hotel, amount: tile.rents[5] }
      : { id: 'third', label: t.houseCost, amount: tile.houseCost };
  const rows = [
    { id: 'base', label: t.rentBase, amount: tile.rents[0] },
    { id: 'monopoly', label: t.rentMonopoly, amount: tile.rents[0] * 2 },
    third,
  ];

  return (
    <div className={style.container}>
      {rows.map((row, idx) => (
        <div key={row.id} className={style.rows[idx]}>
          <span className={style.label}>{row.label}</span>
          <span className={style.values[idx]}>{formatMoney(row.amount, currencySymbol)}</span>
        </div>
      ))}
    </div>
  );
}

function StationRentBody({
  tile,
  currencySymbol,
  t,
  variant,
}: {
  tile: StationTileConfig;
  currencySymbol: string;
  t: Copy;
  variant: DeedRentPreviewVariant;
}) {
  if (variant === 'full') {
    return (
      <div className="space-y-1 text-xs text-[#231b15]">
        <div className="mb-1 flex items-center gap-1.5 border-b border-[#231b15]/15 pb-1 text-[11px] font-bold tracking-wide text-[#4b3828] uppercase">
          <GameIcon name="map" className="h-3.5 w-3.5" />
          <span>{t.stationRentLabel}</span>
        </div>
        {HOUSE_TIERS.map((cnt) => (
          <div key={cnt} className="flex items-center justify-between px-1.5 py-0.5 font-medium">
            <span className="tabular-nums">{cnt}×</span>
            <span className="font-bold tabular-nums">
              {formatMoney(tile.rents[cnt - 1] ?? 0, currencySymbol)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'auction') {
    return (
      <div className="text-center text-[11px] font-semibold text-[#3a2c22] tabular-nums">
        {t.stationRentLabel}: {tile.rents.map((r) => formatMoney(r, currencySymbol)).join(' / ')}
      </div>
    );
  }

  const scale = tile.rents.map((r) => formatMoney(r, currencySymbol)).join(' · ');
  return (
    <div className="text-center text-xs">
      <div className="text-[11px] font-semibold text-[#5c4938]">{t.stationRentLabel}</div>
      <div className="mt-0.5 font-extrabold tracking-tight text-[#231b15] tabular-nums">
        {scale}
      </div>
    </div>
  );
}

function UtilityRentBody({ t, variant }: { t: Copy; variant: DeedRentPreviewVariant }) {
  if (variant === 'full') {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-teal-800/20 bg-teal-900/10 p-2 text-xs font-semibold text-[#1e3a38]">
        <GameIcon name="bolt" className="mt-0.5 h-4 w-4 text-teal-700" />
        <p className="leading-snug">{t.utilityRentRule}</p>
      </div>
    );
  }
  const className =
    variant === 'auction'
      ? 'text-center text-[11px] text-[#3a2c22]'
      : 'text-center text-[11px] font-semibold text-[#47382b]';
  return <div className={className}>{t.utilityRentRule}</div>;
}

/** Render a street, station, or utility rent preview in full, summary, or auction density. */
export function DeedRentPreview({ tile, currencySymbol, language, variant }: DeedRentPreviewProps) {
  const t = useT(language);

  if (tile.kind === 'street') {
    return variant === 'full' ? (
      <StreetFullRows tile={tile} currencySymbol={currencySymbol} t={t} />
    ) : (
      <StreetCompactRows tile={tile} currencySymbol={currencySymbol} t={t} variant={variant} />
    );
  }

  if (tile.kind === 'station') {
    return <StationRentBody tile={tile} currencySymbol={currencySymbol} t={t} variant={variant} />;
  }

  if (tile.kind === 'utility') {
    return <UtilityRentBody t={t} variant={variant} />;
  }

  return null;
}
