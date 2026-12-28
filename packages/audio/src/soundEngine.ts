import type { DomainEvent } from '@bil/engine';
import { type AudioSettings, clamp } from '@bil/shared';
import { mapEventToSfx, playSfxRecipe, type ToneOptions } from './_internal/sfxRecipes';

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
  | 'cardDeal'
  | 'cardShuffle'
  | 'chipClink'
  | 'piecePlace'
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
  | 'turnChime'
  | 'buzzer'
  | 'countdownTick'
  | 'roundStart';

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
  return clamp(vol, 0, 1);
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = { ...DEFAULT_SETTINGS };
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
      if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {});
      return;
    }
    if (!this.bgmStarted || this.settings.bgmMuted) return;
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {});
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
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  getAudioSettings(): AudioSettings {
    return { ...this.settings };
  }

  private applyBgmMuteState(muted: boolean): void {
    this.settings.bgmMuted = muted;
    if (muted) this.stopBgmLoop();
    else if (this.bgmStarted) this.startBgmLoop();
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
  }

  setBgmVolume(vol: number): void {
    this.settings.bgmVolume = clampVolume(vol, this.settings.bgmVolume);
  }

  startBgm(): void {
    this.bgmStarted = true;
    if (!this.settings.bgmMuted) this.startBgmLoop();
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
    this.bgmTimer = window.setInterval(() => this.scheduleBgmStep(), BGM_STEP_MS);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined')
      window.clearInterval(this.bgmTimer);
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
    this.tone({
      ctx,
      freq,
      duration: 0.52,
      type: 'sine',
      gainLevel: 0.14 * vol,
      startTime: now,
      rawGain: true,
    });
    this.tone({
      ctx,
      freq: freq * 2,
      duration: 0.18,
      type: 'triangle',
      gainLevel: 0.03 * vol,
      startTime: now,
      rawGain: true,
    });

    // Subtle warm bass root on downbeat of each chord
    if (noteIdx === 0)
      this.tone({
        ctx,
        freq: rootFreq * 0.5,
        duration: 0.9,
        type: 'sine',
        gainLevel: 0.09 * vol,
        startTime: now,
        rawGain: true,
      });
    this.bgmStep = (this.bgmStep + 1) % (BGM_CHORDS.length * 5);
  }

  play(id: SoundEffectId): void {
    // Resume BGM loop on first user SFX gesture if BGM was started and unmuted
    if (this.bgmStarted && !this.settings.bgmMuted && this.bgmTimer === null) this.startBgmLoop();
    if (this.settings.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    playSfxRecipe(id, ctx, ctx.currentTime, (opts) => this.tone(opts));
  }

  playForEvents(events: readonly DomainEvent[]): void {
    for (const ev of events) {
      const sfx = mapEventToSfx(ev);
      if (sfx) this.play(sfx);
    }
  }

  private tone(opts: ToneOptions): void {
    const { ctx, freq, duration, type, gainLevel, startTime, endFreq, rawGain = false } = opts;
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
