import type { LoToEvent, LoToGameConfig } from '@bil/game-lo-to';

/** Sound effect IDs used by the Lô Tô Hội Xuân client via soundEngine. */
export type LoToSfxId = 'roundStart' | 'piecePlace' | 'buzzer' | 'victory' | 'uiClick';

/** Progress snapshot computed for a single horizontal row on a Lô Tô ticket. */
export interface LoToRowStatus {
  readonly matched: number;
  readonly total: number;
  readonly isComplete: boolean;
  readonly isHot: boolean;
}

const LO_TO_EVENT_SFX: Partial<Record<LoToEvent['type'], LoToSfxId>> = {
  LO_TO_STARTED: 'roundStart',
  LO_TO_NUMBER_DRAWN: 'uiClick',
  LO_TO_NUMBER_MARKED: 'piecePlace',
  LO_TO_FALSE_KINH: 'buzzer',
  LO_TO_GAME_WON: 'victory',
};

const LO_TO_BALL_BAND_STYLES = [
  'from-red-500 to-rose-700 border-amber-200/80 text-white',
  'from-amber-400 to-orange-600 border-yellow-100/90 text-red-950',
  'from-emerald-500 to-teal-700 border-emerald-200/80 text-white',
  'from-rose-500 to-red-700 border-rose-100/85 text-white',
  'from-yellow-400 to-amber-600 border-yellow-100/90 text-amber-950',
  'from-teal-500 to-emerald-700 border-amber-100/80 text-white',
] as const;

/** Column range labels displayed above the 9 decade columns of a Vietnamese Lô Tô ticket. */
export const LO_TO_COLUMN_LABELS: readonly string[] = [
  '1-9',
  '10',
  '20',
  '30',
  '40',
  '50',
  '60',
  '70',
  '80+',
];

/** Map Lô Tô domain events into soundEngine effect identifiers in playback order. */
export function mapLoToEventsToSfx(events: readonly LoToEvent[]): LoToSfxId[] {
  const cues: LoToSfxId[] = [];
  let sawDrawn = false;
  for (const event of events) {
    if (event.type === 'LO_TO_NUMBER_DRAWN') {
      sawDrawn = true;
      cues.push('uiClick');
      continue;
    }
    if (event.type === 'LO_TO_NUMBER_MARKED' && sawDrawn && cues.includes('piecePlace')) {
      continue;
    }
    const mapped = LO_TO_EVENT_SFX[event.type];
    if (mapped) cues.push(mapped);
  }
  return cues;
}

/** Evaluate how many numbers on a ticket row have been called and whether it is hot or complete. */
export function computeRowComplete(
  row: readonly (number | null)[],
  calledSet: ReadonlySet<number>,
): LoToRowStatus {
  let matched = 0;
  let total = 0;
  for (const cell of row) {
    if (cell === null) continue;
    total += 1;
    if (calledSet.has(cell)) matched += 1;
  }
  const isComplete = total > 0 && matched === total;
  const isHot = total > 0 && matched === total - 1;
  return { matched, total, isComplete, isHot };
}

/** Parse untrusted online room configuration into a normalized LoToGameConfig object. */
export function parseLoToConfig(raw: unknown): LoToGameConfig {
  if (!raw || typeof raw !== 'object') return { autoMark: true };
  const record = raw as { autoMark?: unknown };
  return {
    autoMark: typeof record.autoMark === 'boolean' ? record.autoMark : true,
  };
}

/** Return the festive spring gradient classes for a numbered Lô Tô ball. */
export function getLoToBallStyle(ballNumber: number): string {
  const decade = Math.floor(Math.max(0, ballNumber - 1) / 15);
  return (
    LO_TO_BALL_BAND_STYLES[decade % LO_TO_BALL_BAND_STYLES.length] ?? LO_TO_BALL_BAND_STYLES[0]
  );
}
