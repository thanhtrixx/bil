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

/** Callback signature matching SoundEngine.tone for scheduling procedural Web Audio oscillators. */
export type ToneFn = (
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType,
  gainLevel: number,
  startTime: number,
  endFreq?: number,
  rawGain?: boolean,
) => void;

function playSequence(
  ctx: AudioContext,
  now: number,
  tone: ToneFn,
  freqs: readonly number[],
  step: number,
  duration: number,
  type: OscillatorType,
  gain: number,
): void {
  freqs.forEach((freq, idx) => {
    tone(ctx, freq, duration, type, gain, now + idx * step);
  });
}

function playCoreSfx(id: SoundEffectId, ctx: AudioContext, now: number, tone: ToneFn): boolean {
  switch (id) {
    case 'uiClick':
      tone(ctx, 320, 0.032, 'triangle', 0.16, now, 190);
      tone(ctx, 880, 0.018, 'sine', 0.1, now, 540);
      return true;
    case 'panelOpen':
      tone(ctx, 210, 0.09, 'sine', 0.09, now, 340);
      tone(ctx, 420, 0.11, 'triangle', 0.07, now + 0.02, 560);
      return true;
    case 'gavelTap':
      tone(ctx, 260, 0.045, 'triangle', 0.24, now, 115);
      tone(ctx, 165, 0.085, 'sine', 0.22, now + 0.004, 98);
      tone(ctx, 920, 0.02, 'square', 0.05, now, 420);
      return true;
    case 'turnChime':
      tone(ctx, 659.25, 0.18, 'sine', 0.16, now);
      tone(ctx, 1318.51, 0.08, 'triangle', 0.05, now);
      tone(ctx, 880, 0.26, 'sine', 0.18, now + 0.11);
      tone(ctx, 1760, 0.11, 'triangle', 0.05, now + 0.11);
      return true;
    case 'saveClick':
      tone(ctx, 480, 0.045, 'sine', 0.14, now);
      tone(ctx, 720, 0.065, 'sine', 0.16, now + 0.045);
      return true;
    case 'buzzer':
      tone(ctx, 520, 0.09, 'sawtooth', 0.15, now, 480);
      tone(ctx, 780, 0.09, 'square', 0.09, now);
      tone(ctx, 660, 0.14, 'sawtooth', 0.17, now + 0.105, 620);
      tone(ctx, 990, 0.14, 'square', 0.1, now + 0.105);
      return true;
    case 'countdownTick':
      tone(ctx, 1120, 0.035, 'square', 0.12, now, 880);
      tone(ctx, 1680, 0.02, 'sine', 0.08, now);
      return true;
    case 'roundStart':
      tone(ctx, 392.0, 0.16, 'sine', 0.18, now);
      tone(ctx, 783.99, 0.08, 'triangle', 0.06, now);
      tone(ctx, 523.25, 0.28, 'sine', 0.22, now + 0.12);
      tone(ctx, 1046.5, 0.14, 'triangle', 0.07, now + 0.12);
      return true;
    default:
      return false;
  }
}

function playTabletopSfx(id: SoundEffectId, ctx: AudioContext, now: number, tone: ToneFn): boolean {
  switch (id) {
    case 'diceRoll':
      for (let i = 0; i < 4; i++) {
        tone(ctx, 220 + i * 55, 0.045, 'triangle', 0.18, now + i * 0.055);
      }
      return true;
    case 'doublesChime':
      tone(ctx, 880, 0.12, 'sine', 0.2, now);
      tone(ctx, 1318.51, 0.14, 'triangle', 0.16, now + 0.03);
      tone(ctx, 1108.73, 0.16, 'sine', 0.22, now + 0.11);
      tone(ctx, 1661.22, 0.22, 'triangle', 0.18, now + 0.14);
      return true;
    case 'tokenHop':
      tone(ctx, 420, 0.06, 'sine', 0.14, now, 620);
      return true;
    case 'cardFlip':
      tone(ctx, 720, 0.05, 'sine', 0.14, now, 980);
      return true;
    case 'cardDeal':
      tone(ctx, 560, 0.045, 'triangle', 0.14, now, 1180);
      tone(ctx, 1450, 0.022, 'sine', 0.08, now + 0.018, 860);
      return true;
    case 'cardShuffle':
      for (let i = 0; i < 5; i++) {
        tone(ctx, 640 + i * 95, 0.028, 'triangle', 0.11, now + i * 0.032, 980 + i * 70);
      }
      return true;
    case 'chipClink':
      tone(ctx, 1980, 0.055, 'sine', 0.16, now, 1620);
      tone(ctx, 3120, 0.032, 'triangle', 0.09, now + 0.004, 2480);
      return true;
    case 'piecePlace':
      tone(ctx, 290, 0.05, 'triangle', 0.24, now, 128);
      tone(ctx, 145, 0.075, 'sine', 0.2, now + 0.003, 84);
      tone(ctx, 760, 0.018, 'square', 0.045, now, 360);
      return true;
    default:
      return false;
  }
}

function playMonopolySfx(id: SoundEffectId, ctx: AudioContext, now: number, tone: ToneFn): void {
  switch (id) {
    case 'buyProperty':
      tone(ctx, 523.25, 0.09, 'triangle', 0.25, now);
      tone(ctx, 659.25, 0.12, 'triangle', 0.25, now + 0.07);
      tone(ctx, 783.99, 0.18, 'triangle', 0.25, now + 0.14);
      break;
    case 'cashGain':
      tone(ctx, 880, 0.08, 'sine', 0.2, now);
      tone(ctx, 1174.66, 0.14, 'sine', 0.2, now + 0.06);
      break;
    case 'cashLoss':
      tone(ctx, 330, 0.1, 'sawtooth', 0.12, now, 220);
      break;
    case 'coinArc':
      playSequence(ctx, now, tone, [783.99, 987.77, 1174.66, 1567.98], 0.042, 0.08, 'sine', 0.16);
      break;
    case 'buildHouse':
      tone(ctx, 300, 0.06, 'square', 0.12, now);
      tone(ctx, 450, 0.09, 'triangle', 0.2, now + 0.06);
      break;
    case 'hotelUpgrade':
      tone(ctx, 196.0, 0.08, 'square', 0.14, now);
      playSequence(
        ctx,
        now + 0.05,
        tone,
        [392.0, 523.25, 659.25, 783.99, 1046.5],
        0.055,
        0.14,
        'triangle',
        0.2,
      );
      break;
    case 'auctionBid':
      tone(ctx, 600, 0.07, 'triangle', 0.18, now);
      break;
    case 'auctionWin':
      tone(ctx, 587.33, 0.1, 'triangle', 0.22, now);
      tone(ctx, 880, 0.2, 'triangle', 0.24, now + 0.09);
      break;
    case 'jailClang':
      tone(ctx, 160, 0.22, 'sawtooth', 0.18, now, 110);
      tone(ctx, 115, 0.25, 'square', 0.12, now + 0.08);
      break;
    case 'jailRelease':
      tone(ctx, 293.66, 0.06, 'triangle', 0.16, now);
      tone(ctx, 392.0, 0.1, 'triangle', 0.2, now + 0.06);
      tone(ctx, 587.33, 0.2, 'sine', 0.22, now + 0.13);
      break;
    case 'monopolyFanfare':
      playSequence(ctx, now, tone, [523.25, 659.25, 783.99, 1046.5], 0.08, 0.22, 'triangle', 0.22);
      playSequence(
        ctx,
        now + 0.02,
        tone,
        [784.875, 988.875, 1175.985, 1569.75],
        0.08,
        0.18,
        'sine',
        0.12,
      );
      break;
    case 'freeParkingJackpot':
      playSequence(
        ctx,
        now,
        tone,
        [523.25, 587.33, 659.25, 783.99, 1046.5, 1318.51],
        0.048,
        0.12,
        'sine',
        0.18,
      );
      tone(ctx, 1567.98, 0.28, 'triangle', 0.22, now + 0.3);
      break;
    case 'bankrupt':
      tone(ctx, 260, 0.16, 'sawtooth', 0.18, now, 180);
      tone(ctx, 165, 0.3, 'sawtooth', 0.18, now + 0.16, 95);
      break;
    case 'victory':
      playSequence(ctx, now, tone, [523.25, 659.25, 783.99, 1046.5], 0.11, 0.22, 'triangle', 0.25);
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
  if (playCoreSfx(id, ctx, now, tone)) return;
  if (playTabletopSfx(id, ctx, now, tone)) return;
  playMonopolySfx(id, ctx, now, tone);
}
