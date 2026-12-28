import type { DomainEvent } from '@bil/engine';
import type { SoundEffectId } from '../soundEngine';

const STATIC_EVENT_SFX: Partial<Record<DomainEvent['type'], SoundEffectId>> = {
  PROPERTY_BOUGHT: 'buyProperty',
  PASSED_GO: 'cashGain',
  RENT_PAID: 'coinArc',
  TAX_PAID: 'cashLoss',
  HOUSE_SOLD: 'cashGain',
  PROPERTY_MORTGAGED: 'cashGain',
  PROPERTY_UNMORTGAGED: 'cashLoss',
  TRADE_ACCEPTED: 'buyProperty',
  TRADE_REJECTED: 'uiClick',
  CARD_DRAWN: 'cardFlip',
  AUCTION_BID: 'auctionBid',
  AUCTION_WON: 'auctionWin',
  SENT_TO_JAIL: 'jailClang',
  RELEASED_FROM_JAIL: 'jailRelease',
  PLAYER_BANKRUPT: 'bankrupt',
  GAME_WON: 'victory',
  MONOPOLY_COMPLETED: 'monopolyFanfare',
  FREE_PARKING_COLLECTED: 'freeParkingJackpot',
};

/** Maps a Monopoly DomainEvent to its corresponding SoundEffectId, or null if silent. */
export function mapEventToSfx(ev: DomainEvent): SoundEffectId | null {
  if (ev.type === 'DICE_ROLLED') return ev.isDoubles ? 'doublesChime' : 'diceRoll';
  if (ev.type === 'HOUSE_BUILT') return ev.houses === 5 ? 'hotelUpgrade' : 'buildHouse';
  return STATIC_EVENT_SFX[ev.type] ?? null;
}

/** Options for scheduling a single procedural Web Audio oscillator tone. */
export interface ToneOptions {
  ctx: AudioContext;
  freq: number;
  duration: number;
  type: OscillatorType;
  gainLevel: number;
  startTime: number;
  endFreq?: number;
  rawGain?: boolean;
}

/** Callback signature matching SoundEngine.tone for scheduling procedural Web Audio oscillators. */
export type ToneFn = (opts: ToneOptions) => void;

interface SequenceOptions {
  ctx: AudioContext;
  now: number;
  tone: ToneFn;
  freqs: readonly number[];
  step: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

type ToneSpec = readonly [
  freq: number,
  duration: number,
  type: OscillatorType,
  gainLevel: number,
  offset?: number,
  endFreq?: number,
];

function emitTones(ctx: AudioContext, now: number, tone: ToneFn, specs: readonly ToneSpec[]): void {
  for (const [freq, duration, type, gainLevel, offset = 0, endFreq] of specs) {
    tone({
      ctx,
      freq,
      duration,
      type,
      gainLevel,
      startTime: now + offset,
      ...(endFreq !== undefined ? { endFreq } : {}),
    });
  }
}

function playSequence(opts: SequenceOptions): void {
  const { ctx, now, tone, freqs, step, duration, type, gain } = opts;
  freqs.forEach((freq, idx) => {
    tone({ ctx, freq, duration, type, gainLevel: gain, startTime: now + idx * step });
  });
}

const STATIC_SFX_RECIPES: Partial<Record<SoundEffectId, readonly ToneSpec[]>> = {
  uiClick: [
    [320, 0.032, 'triangle', 0.16, 0, 190],
    [880, 0.018, 'sine', 0.1, 0, 540],
  ],
  panelOpen: [
    [210, 0.09, 'sine', 0.09, 0, 340],
    [420, 0.11, 'triangle', 0.07, 0.02, 560],
  ],
  gavelTap: [
    [260, 0.045, 'triangle', 0.24, 0, 115],
    [165, 0.085, 'sine', 0.22, 0.004, 98],
    [920, 0.02, 'square', 0.05, 0, 420],
  ],
  turnChime: [
    [659.25, 0.18, 'sine', 0.16],
    [1318.51, 0.08, 'triangle', 0.05],
    [880, 0.26, 'sine', 0.18, 0.11],
    [1760, 0.11, 'triangle', 0.05, 0.11],
  ],
  saveClick: [
    [480, 0.045, 'sine', 0.14],
    [720, 0.065, 'sine', 0.16, 0.045],
  ],
  buzzer: [
    [520, 0.09, 'sawtooth', 0.15, 0, 480],
    [780, 0.09, 'square', 0.09],
    [660, 0.14, 'sawtooth', 0.17, 0.105, 620],
    [990, 0.14, 'square', 0.1, 0.105],
  ],
  countdownTick: [
    [1120, 0.035, 'square', 0.12, 0, 880],
    [1680, 0.02, 'sine', 0.08],
  ],
  roundStart: [
    [392.0, 0.16, 'sine', 0.18],
    [783.99, 0.08, 'triangle', 0.06],
    [523.25, 0.28, 'sine', 0.22, 0.12],
    [1046.5, 0.14, 'triangle', 0.07, 0.12],
  ],
  doublesChime: [
    [880, 0.12, 'sine', 0.2],
    [1318.51, 0.14, 'triangle', 0.16, 0.03],
    [1108.73, 0.16, 'sine', 0.22, 0.11],
    [1661.22, 0.22, 'triangle', 0.18, 0.14],
  ],
  tokenHop: [[420, 0.06, 'sine', 0.14, 0, 620]],
  cardFlip: [[720, 0.05, 'sine', 0.14, 0, 980]],
  cardDeal: [
    [560, 0.045, 'triangle', 0.14, 0, 1180],
    [1450, 0.022, 'sine', 0.08, 0.018, 860],
  ],
  chipClink: [
    [1980, 0.055, 'sine', 0.16, 0, 1620],
    [3120, 0.032, 'triangle', 0.09, 0.004, 2480],
  ],
  piecePlace: [
    [290, 0.05, 'triangle', 0.24, 0, 128],
    [145, 0.075, 'sine', 0.2, 0.003, 84],
    [760, 0.018, 'square', 0.045, 0, 360],
  ],
  buyProperty: [
    [523.25, 0.09, 'triangle', 0.25],
    [659.25, 0.12, 'triangle', 0.25, 0.07],
    [783.99, 0.18, 'triangle', 0.25, 0.14],
  ],
  cashGain: [
    [880, 0.08, 'sine', 0.2],
    [1174.66, 0.14, 'sine', 0.2, 0.06],
  ],
  cashLoss: [[330, 0.1, 'sawtooth', 0.12, 0, 220]],
  buildHouse: [
    [300, 0.06, 'square', 0.12],
    [450, 0.09, 'triangle', 0.2, 0.06],
  ],
  auctionBid: [[600, 0.07, 'triangle', 0.18]],
  auctionWin: [
    [587.33, 0.1, 'triangle', 0.22],
    [880, 0.2, 'triangle', 0.24, 0.09],
  ],
  jailClang: [
    [160, 0.22, 'sawtooth', 0.18, 0, 110],
    [115, 0.25, 'square', 0.12, 0.08],
  ],
  jailRelease: [
    [293.66, 0.06, 'triangle', 0.16],
    [392.0, 0.1, 'triangle', 0.2, 0.06],
    [587.33, 0.2, 'sine', 0.22, 0.13],
  ],
  bankrupt: [
    [260, 0.16, 'sawtooth', 0.18, 0, 180],
    [165, 0.3, 'sawtooth', 0.18, 0.16, 95],
  ],
};

function playDynamicSfx(id: SoundEffectId, ctx: AudioContext, now: number, tone: ToneFn): void {
  switch (id) {
    case 'diceRoll':
      for (let i = 0; i < 4; i++) {
        tone({
          ctx,
          freq: 220 + i * 55,
          duration: 0.045,
          type: 'triangle',
          gainLevel: 0.18,
          startTime: now + i * 0.055,
        });
      }
      break;
    case 'cardShuffle':
      for (let i = 0; i < 5; i++) {
        tone({
          ctx,
          freq: 640 + i * 95,
          duration: 0.028,
          type: 'triangle',
          gainLevel: 0.11,
          startTime: now + i * 0.032,
          endFreq: 980 + i * 70,
        });
      }
      break;
    case 'coinArc':
      playSequence({
        ctx,
        now,
        tone,
        freqs: [783.99, 987.77, 1174.66, 1567.98],
        step: 0.042,
        duration: 0.08,
        type: 'sine',
        gain: 0.16,
      });
      break;
    case 'hotelUpgrade':
      emitTones(ctx, now, tone, [[196.0, 0.08, 'square', 0.14]]);
      playSequence({
        ctx,
        now: now + 0.05,
        tone,
        freqs: [392.0, 523.25, 659.25, 783.99, 1046.5],
        step: 0.055,
        duration: 0.14,
        type: 'triangle',
        gain: 0.2,
      });
      break;
    case 'monopolyFanfare':
      playSequence({
        ctx,
        now,
        tone,
        freqs: [523.25, 659.25, 783.99, 1046.5],
        step: 0.08,
        duration: 0.22,
        type: 'triangle',
        gain: 0.22,
      });
      playSequence({
        ctx,
        now: now + 0.02,
        tone,
        freqs: [784.875, 988.875, 1175.985, 1569.75],
        step: 0.08,
        duration: 0.18,
        type: 'sine',
        gain: 0.12,
      });
      break;
    case 'freeParkingJackpot':
      playSequence({
        ctx,
        now,
        tone,
        freqs: [523.25, 587.33, 659.25, 783.99, 1046.5, 1318.51],
        step: 0.048,
        duration: 0.12,
        type: 'sine',
        gain: 0.18,
      });
      emitTones(ctx, now, tone, [[1567.98, 0.28, 'triangle', 0.22, 0.3]]);
      break;
    case 'victory':
      playSequence({
        ctx,
        now,
        tone,
        freqs: [523.25, 659.25, 783.99, 1046.5],
        step: 0.11,
        duration: 0.22,
        type: 'triangle',
        gain: 0.25,
      });
      break;
  }
}

/** Plays the procedural Web Audio recipe for the requested SoundEffectId. */
export function playSfxRecipe(
  id: SoundEffectId,
  ctx: AudioContext,
  now: number,
  tone: ToneFn,
): void {
  const specs = STATIC_SFX_RECIPES[id];
  if (specs) {
    emitTones(ctx, now, tone, specs);
    return;
  }
  playDynamicSfx(id, ctx, now, tone);
}
