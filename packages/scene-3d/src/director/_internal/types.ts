import type { CardDeckType, GameState } from '@bil/engine';
import type { AnimationSpeed } from '@bil/shared';

export interface ActiveTokenHop {
  playerId: string;
  path: number[];
  stepIndex: number;
  stepProgress: number;
  inJail: boolean;
}

export interface DiceVisualState {
  values: [number, number];
  rolling: boolean;
  progress: number;
  key: number;
}

export interface VfxBurst {
  id: number;
  tileIndex: number;
  color: string;
  age: number;
  duration: number;
}

export interface CoinArc {
  id: number;
  fromTile: number | 'center';
  toTile: number | 'center';
  age: number;
  duration: number;
  count: number;
}

export interface FloatingBadge {
  id: number;
  tileIndex: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

export interface CardFlipState {
  id: number;
  deck: CardDeckType;
  age: number;
  duration: number;
}

export interface JailAnimState {
  mode: 'drop' | 'rise';
  age: number;
  duration: number;
}

export interface MonopolyFlash {
  id: number;
  tileIndices: number[];
  color: string;
  age: number;
  duration: number;
}

export interface ConfettiBurst {
  id: number;
  tileIndex: number | 'center';
  age: number;
  duration: number;
  seed: number;
}

export interface AnimationDirectorData {
  isAnimating: boolean;
  speed: AnimationSpeed;
  displayedPositions: Record<string, number>;
  activeHop: ActiveTokenHop | null;
  dice: DiceVisualState;
  vfxBursts: VfxBurst[];
  buildingPopTimes: Record<number, number>;
  coinArcs: CoinArc[];
  floatingBadges: FloatingBadge[];
  cardFlip: CardFlipState | null;
  jailAnim: JailAnimState | null;
  monopolyFlash: MonopolyFlash | null;
  celebrationConfetti: ConfettiBurst[];
}

export interface EnqueueContext {
  nextState: GameState;
  dice: DiceVisualState;
  hop: ActiveTokenHop | null;
  bursts: VfxBurst[];
  popTimes: Record<number, number>;
  positions: Record<string, number>;
  coinArcs: CoinArc[];
  floatingBadges: FloatingBadge[];
  cardFlip: CardFlipState | null;
  jailAnim: JailAnimState | null;
  monopolyFlash: MonopolyFlash | null;
  confetti: ConfettiBurst[];
}
