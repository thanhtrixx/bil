import type { DomainEvent } from '@bil/engine';
import type { AudioSettings } from '@bil/shared';

export type { AudioSettings };

/** Identifier for procedural Web Audio sound effects synthesized by soundEngine. */
export type SoundEffectId =
  | 'diceRoll'
  | 'doublesChime'
  | 'tokenHop'
  | 'buyProperty'
  | 'cashGain'
  | 'cashLoss'
  | 'coinArc'
  | 'buildHouse'
  | 'hotelUpgrade'
  | 'auctionBid'
  | 'auctionWin'
  | 'cardFlip'
  | 'jailClang'
  | 'jailRelease'
  | 'monopolyFanfare'
  | 'freeParkingJackpot'
  | 'bankrupt'
  | 'victory'
  | 'saveClick'
  | 'uiClick'
  | 'panelOpen'
  | 'gavelTap'
  | 'turnChime';

const STORAGE_KEY = 'bil:audio:v1';

const DEFAULT_SETTINGS: AudioSettings = {
  sfxVolume: 0.6,
  bgmVolume: 0.25,
  sfxMuted: false,
  bgmMuted: false,
};

// Warm tabletop chill progression: Cmaj9 -> Am9 -> Fmaj9 -> G6/9
const BGM_CHORDS: readonly (readonly number[])[] = [
  [261.63, 329.63, 392.0, 493.88, 587.33],
  [220.0, 261.63, 329.63, 392.0, 493.88],
  [174.61, 220.0, 261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66, 329.63, 440.0],
];

const BGM_STEP_MS = 380;

function clampVolume(vol: number, fallback: number): number {
  if (typeof vol !== 'number' || !Number.isFinite(vol)) return fallback;
  return Math.max(0, Math.min(1, vol));
}

function loadSettings(): AudioSettings {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return { ...DEFAULT_SETTINGS };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      sfxVolume: clampVolume(
        parsed.sfxVolume ?? DEFAULT_SETTINGS.sfxVolume,
        DEFAULT_SETTINGS.sfxVolume,
      ),
      bgmVolume: clampVolume(
        parsed.bgmVolume ?? DEFAULT_SETTINGS.bgmVolume,
        DEFAULT_SETTINGS.bgmVolume,
      ),
      sfxMuted: typeof parsed.sfxMuted === 'boolean' ? parsed.sfxMuted : DEFAULT_SETTINGS.sfxMuted,
      bgmMuted: typeof parsed.bgmMuted === 'boolean' ? parsed.bgmMuted : DEFAULT_SETTINGS.bgmMuted,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings: AudioSettings): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in headless/private/SSR environments
  }
}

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

function mapEventToSfx(ev: DomainEvent): SoundEffectId | null {
  if (ev.type === 'DICE_ROLLED') return ev.isDoubles ? 'doublesChime' : 'diceRoll';
  if (ev.type === 'HOUSE_BUILT') return ev.houses === 5 ? 'hotelUpgrade' : 'buildHouse';
  return STATIC_EVENT_SFX[ev.type] ?? null;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = loadSettings();
  private bgmStarted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => this.handleVisibilityChange());
    }
  }

  private handleVisibilityChange(): void {
    if (document.hidden) {
      this.stopBgmLoop();
      if (this.ctx?.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
      return;
    }
    if (!this.bgmStarted || this.settings.bgmMuted) return;
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.startBgmLoop();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getAudioSettings(): AudioSettings {
    return { ...this.settings };
  }

  private applyBgmMuteState(muted: boolean): void {
    this.settings.bgmMuted = muted;
    saveSettings(this.settings);
    if (muted) {
      this.stopBgmLoop();
    } else if (this.bgmStarted) {
      this.startBgmLoop();
    }
  }

  setMuted(muted: boolean): void {
    this.settings.sfxMuted = muted;
    this.applyBgmMuteState(muted);
  }

  isMuted(): boolean {
    return this.settings.sfxMuted && this.settings.bgmMuted;
  }

  setSfxMuted(muted: boolean): void {
    this.settings.sfxMuted = muted;
    saveSettings(this.settings);
  }

  setBgmMuted(muted: boolean): void {
    this.applyBgmMuteState(muted);
  }

  setVolume(vol: number): void {
    this.setSfxVolume(vol);
  }

  getVolume(): number {
    return this.settings.sfxVolume;
  }

  setSfxVolume(vol: number): void {
    this.settings.sfxVolume = clampVolume(vol, this.settings.sfxVolume);
    saveSettings(this.settings);
  }

  setBgmVolume(vol: number): void {
    this.settings.bgmVolume = clampVolume(vol, this.settings.bgmVolume);
    saveSettings(this.settings);
  }

  startBgm(): void {
    this.bgmStarted = true;
    if (!this.settings.bgmMuted) {
      this.startBgmLoop();
    }
  }

  stopBgm(): void {
    this.bgmStarted = false;
    this.stopBgmLoop();
  }

  private startBgmLoop(): void {
    if (typeof window === 'undefined' || this.settings.bgmMuted || this.bgmTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.scheduleBgmStep();
    this.bgmTimer = window.setInterval(() => {
      this.scheduleBgmStep();
    }, BGM_STEP_MS);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
    }
    this.bgmTimer = null;
  }

  private scheduleBgmStep(): void {
    if (this.settings.bgmMuted || this.settings.bgmVolume <= 0) return;
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;

    const chordIdx = Math.floor(this.bgmStep / 5) % BGM_CHORDS.length;
    const noteIdx = this.bgmStep % 5;
    const chord = BGM_CHORDS[chordIdx];
    const freq = chord?.[noteIdx];
    const rootFreq = chord?.[0];
    if (freq === undefined || rootFreq === undefined) return;
    const now = ctx.currentTime;
    const vol = this.settings.bgmVolume;

    // Warm marimba / electric-piano fundamental + soft upper harmonic
    this.tone(ctx, freq, 0.52, 'sine', 0.14 * vol, now, undefined, true);
    this.tone(ctx, freq * 2, 0.18, 'triangle', 0.03 * vol, now, undefined, true);

    // Subtle warm bass root on downbeat of each chord
    if (noteIdx === 0) {
      this.tone(ctx, rootFreq * 0.5, 0.9, 'sine', 0.09 * vol, now, undefined, true);
    }

    this.bgmStep = (this.bgmStep + 1) % (BGM_CHORDS.length * 5);
  }

  play(id: SoundEffectId): void {
    // Resume BGM loop on first user SFX gesture if BGM was started and unmuted
    if (this.bgmStarted && !this.settings.bgmMuted && this.bgmTimer === null) {
      this.startBgmLoop();
    }

    if (this.settings.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    switch (id) {
      case 'uiClick':
        this.tone(ctx, 320, 0.032, 'triangle', 0.16, now, 190);
        this.tone(ctx, 880, 0.018, 'sine', 0.1, now, 540);
        break;
      case 'panelOpen':
        this.tone(ctx, 210, 0.09, 'sine', 0.09, now, 340);
        this.tone(ctx, 420, 0.11, 'triangle', 0.07, now + 0.02, 560);
        break;
      case 'gavelTap':
        this.tone(ctx, 260, 0.045, 'triangle', 0.24, now, 115);
        this.tone(ctx, 165, 0.085, 'sine', 0.22, now + 0.004, 98);
        this.tone(ctx, 920, 0.02, 'square', 0.05, now, 420);
        break;
      case 'turnChime':
        this.tone(ctx, 659.25, 0.18, 'sine', 0.16, now);
        this.tone(ctx, 1318.51, 0.08, 'triangle', 0.05, now);
        this.tone(ctx, 880, 0.26, 'sine', 0.18, now + 0.11);
        this.tone(ctx, 1760, 0.11, 'triangle', 0.05, now + 0.11);
        break;
      case 'saveClick':
        this.tone(ctx, 480, 0.045, 'sine', 0.14, now);
        this.tone(ctx, 720, 0.065, 'sine', 0.16, now + 0.045);
        break;
      case 'diceRoll':
        for (let i = 0; i < 4; i++) {
          this.tone(ctx, 220 + i * 55, 0.045, 'triangle', 0.18, now + i * 0.055);
        }
        break;
      case 'doublesChime':
        this.tone(ctx, 880, 0.12, 'sine', 0.2, now);
        this.tone(ctx, 1318.51, 0.14, 'triangle', 0.16, now + 0.03);
        this.tone(ctx, 1108.73, 0.16, 'sine', 0.22, now + 0.11);
        this.tone(ctx, 1661.22, 0.22, 'triangle', 0.18, now + 0.14);
        break;
      case 'tokenHop':
        this.tone(ctx, 420, 0.06, 'sine', 0.14, now, 620);
        break;
      case 'buyProperty':
        this.tone(ctx, 523.25, 0.09, 'triangle', 0.25, now);
        this.tone(ctx, 659.25, 0.12, 'triangle', 0.25, now + 0.07);
        this.tone(ctx, 783.99, 0.18, 'triangle', 0.25, now + 0.14);
        break;
      case 'cashGain':
        this.tone(ctx, 880, 0.08, 'sine', 0.2, now);
        this.tone(ctx, 1174.66, 0.14, 'sine', 0.2, now + 0.06);
        break;
      case 'cashLoss':
        this.tone(ctx, 330, 0.1, 'sawtooth', 0.12, now, 220);
        break;
      case 'coinArc':
        [783.99, 987.77, 1174.66, 1567.98].forEach((freq, idx) => {
          this.tone(ctx, freq, 0.08, 'sine', 0.16, now + idx * 0.042);
        });
        break;
      case 'buildHouse':
        this.tone(ctx, 300, 0.06, 'square', 0.12, now);
        this.tone(ctx, 450, 0.09, 'triangle', 0.2, now + 0.06);
        break;
      case 'hotelUpgrade':
        this.tone(ctx, 196.0, 0.08, 'square', 0.14, now);
        [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this.tone(ctx, freq, 0.14, 'triangle', 0.2, now + 0.05 + idx * 0.055);
        });
        break;
      case 'auctionBid':
        this.tone(ctx, 600, 0.07, 'triangle', 0.18, now);
        break;
      case 'auctionWin':
        this.tone(ctx, 587.33, 0.1, 'triangle', 0.22, now);
        this.tone(ctx, 880, 0.2, 'triangle', 0.24, now + 0.09);
        break;
      case 'cardFlip':
        this.tone(ctx, 720, 0.05, 'sine', 0.14, now, 980);
        break;
      case 'jailClang':
        this.tone(ctx, 160, 0.22, 'sawtooth', 0.18, now, 110);
        this.tone(ctx, 115, 0.25, 'square', 0.12, now + 0.08);
        break;
      case 'jailRelease':
        this.tone(ctx, 293.66, 0.06, 'triangle', 0.16, now);
        this.tone(ctx, 392.0, 0.1, 'triangle', 0.2, now + 0.06);
        this.tone(ctx, 587.33, 0.2, 'sine', 0.22, now + 0.13);
        break;
      case 'monopolyFanfare':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this.tone(ctx, freq, 0.22, 'triangle', 0.22, now + idx * 0.08);
          this.tone(ctx, freq * 1.5, 0.18, 'sine', 0.12, now + idx * 0.08 + 0.02);
        });
        break;
      case 'freeParkingJackpot':
        [523.25, 587.33, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
          this.tone(ctx, freq, 0.12, 'sine', 0.18, now + idx * 0.048);
        });
        this.tone(ctx, 1567.98, 0.28, 'triangle', 0.22, now + 0.3);
        break;
      case 'bankrupt':
        this.tone(ctx, 260, 0.16, 'sawtooth', 0.18, now, 180);
        this.tone(ctx, 165, 0.3, 'sawtooth', 0.18, now + 0.16, 95);
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this.tone(ctx, freq, 0.22, 'triangle', 0.25, now + idx * 0.11);
        });
        break;
    }
  }

  playForEvents(events: readonly DomainEvent[]): void {
    for (const ev of events) {
      const sfx = mapEventToSfx(ev);
      if (sfx) this.play(sfx);
    }
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    duration: number,
    type: OscillatorType,
    gainLevel: number,
    startTime: number,
    endFreq?: number,
    rawGain = false,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    const scaled = rawGain ? gainLevel : gainLevel * this.settings.sfxVolume;
    const peak = Math.max(0.001, scaled);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(peak, startTime + (rawGain ? 0.015 : 0.01));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

/** Singleton procedural Web Audio SFX and chill BGM synthesizer driven by DomainEvents. */
export const soundEngine = new SoundEngine();
