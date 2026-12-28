import type { CardFlightItem, CardInstancePose, OpponentCardFanSpec } from '../Card3D';
import {
  computeDiscardJitterPose,
  computeOpponentFanPoses,
  computeSeatArcAnchors,
  type SeatArcAnchor,
} from '../cardMotion';
import { formatUnoCardFaceKey } from '../cardTextures';
import type { TableCameraShakeState } from '../ResponsiveTableCameraRig';
import type { TabletopBurstRingSpec, TabletopConfettiSpec } from '../TabletopVfx';
import { advanceTimedList } from '../tabletopInstanceUtils';
import type { UnoStageCardRef, UnoStageSeat } from '../UnoStage3D';

/** Mutable animation queues sampled per frame for the 3D UNO stage. */
export interface UnoAnimState {
  flights: CardFlightItem[];
  burstRings: TabletopBurstRingSpec[];
  confetti: TabletopConfettiSpec[];
}

/** Seated UNO player paired with its computed tabletop arc anchor. */
export type UnoSeatedAnchor = { seat: UnoStageSeat; anchor: SeatArcAnchor };

/** Nonce tracker used to detect newly dispatched UNO card plays, draws, and bursts. */
export type UnoNonceSnapshot = { play: number; draw: number; burst: number };

/** Active playable UNO color excluding wild cards. */
export type UnoActiveColor = 'red' | 'yellow' | 'green' | 'blue';

/** Color hex palette mapping active UNO colors to tabletop ring and burst tints. */
export const UNO_COLOR_HEX: Record<UnoActiveColor, string> = {
  red: '#ef4444',
  yellow: '#f59e0b',
  green: '#10b981',
  blue: '#3b82f6',
};

/** World position of the UNO discard pile center. */
export const UNO_DISCARD_POS: [number, number, number] = [0.88, 0, -0.1];

function hashUnoCardSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Maps UNO seats around the tabletop ellipse with the local player anchored at the south slot. */
export function buildUnoSeatAnchors(seats: readonly UnoStageSeat[]): UnoSeatedAnchor[] {
  if (seats.length === 0) return [];
  const anchors = computeSeatArcAnchors(seats.length, 3.25, 2.25, 0);
  const localIdx = Math.max(
    0,
    seats.findIndex((s) => s.isLocal),
  );
  return seats.map((seat, i) => ({
    seat,
    anchor: anchors[(i - localIdx + seats.length) % seats.length]!,
  }));
}

/** Builds jittered discard stack card poses keeping the latest card on top. */
export function buildUnoDiscardPoses(
  recent: readonly UnoStageCardRef[],
  top: UnoStageCardRef | null,
): CardInstancePose[] {
  const stack = recent.filter((c) => !top || c.id !== top.id).slice(-6);
  if (top) stack.push(top);
  return stack.map((card, i) => {
    const pose = computeDiscardJitterPose(
      i,
      stack.length,
      UNO_DISCARD_POS,
      hashUnoCardSeed(card.id),
      0,
    );
    return { id: card.id, faceKey: formatUnoCardFaceKey(card.color, card.value), ...pose };
  });
}

/** Builds face-down opponent card fan specs around the tabletop arc. */
export function buildUnoOpponentFans(seated: readonly UnoSeatedAnchor[]): OpponentCardFanSpec[] {
  return seated
    .filter(({ seat }) => !seat.isLocal && seat.handCount > 0)
    .map(({ seat, anchor: a }) => {
      const n = Math.min(seat.handCount, 12);
      const spread = Math.min(1.65, 0.45 + n * 0.16);
      return {
        id: seat.id,
        poses: computeOpponentFanPoses(
          n,
          [a.position[0], 0.02, a.position[2]],
          a.yaw,
          spread,
          0.24,
        ),
      };
    });
}

function triggerUnoFlight(
  anchor: SeatArcAnchor | undefined,
  card: UnoStageCardRef | null,
  isDraw: boolean,
): CardFlightItem {
  const seat: [number, number, number] = anchor
    ? [anchor.position[0], isDraw ? 0.18 : 0.34, anchor.position[2]]
    : [0, isDraw ? 0.18 : 0.34, 2.25];
  const yaw = anchor?.yaw ?? 0;
  const base = { age: 0, faceDown: isDraw, faceKey: 'wild:wild' };
  if (isDraw) {
    return {
      ...base,
      from: [-0.88, 0.2, -0.1],
      to: seat,
      duration: 0.42,
      arcHeight: 0.92,
      startRot: [0, 0, Math.PI],
      targetRot: [0, yaw, Math.PI],
    };
  }
  const faceKey = card ? formatUnoCardFaceKey(card.color, card.value) : 'wild:wild';
  return {
    ...base,
    faceKey,
    from: seat,
    to: [0.88, 0.1, -0.1],
    duration: 0.34,
    arcHeight: 0.72,
    startRot: [-0.24, yaw, 0],
    targetRot: [0, 0, 0],
  };
}

function resolveUnoActorAnchor(
  seats: readonly UnoSeatedAnchor[],
  prevActiveId: string | null,
): SeatArcAnchor | undefined {
  const prevActor = prevActiveId ? seats.find((e) => e.seat.id === prevActiveId) : undefined;
  return (prevActor ?? seats.find((e) => e.seat.isActive) ?? seats[0])?.anchor;
}

/** Queues UNO play, draw, and burst VFX when their corresponding nonces advance. */
export function syncUnoNonces(
  prev: UnoNonceSnapshot,
  next: UnoNonceSnapshot,
  anim: UnoAnimState,
  seated: readonly UnoSeatedAnchor[],
  prevActiveId: string | null,
  topDiscard: UnoStageCardRef | null,
  activeColor: UnoActiveColor,
): TableCameraShakeState | null {
  const anchor = resolveUnoActorAnchor(seated, prevActiveId);
  if (next.play !== prev.play) {
    prev.play = next.play;
    anim.flights.push(triggerUnoFlight(anchor, topDiscard, false));
  }
  if (next.draw !== prev.draw) {
    prev.draw = next.draw;
    anim.flights.push(triggerUnoFlight(anchor, null, true));
  }
  if (next.burst === prev.burst) return null;
  prev.burst = next.burst;
  const color = UNO_COLOR_HEX[activeColor];
  anim.burstRings.push({ position: UNO_DISCARD_POS, color, age: 0, duration: 0.65 });
  anim.confetti.push({
    origin: [0.88, 0.18, -0.1],
    seed: next.burst * 41 + 7,
    age: 0,
    duration: 1.35,
    count: 26,
  });
  return { age: 0, duration: 0.28, intensity: 0.1 };
}

/** Returns true when any UNO animation queue or camera shake is still active. */
export function isUnoAnimActive(
  anim: UnoAnimState,
  shake: TableCameraShakeState,
  paused: boolean,
): boolean {
  if (paused) return false;
  const shaking = shake.duration > 0 && shake.intensity > 0 && shake.age < shake.duration;
  return (
    anim.flights.length > 0 || anim.burstRings.length > 0 || anim.confetti.length > 0 || shaking
  );
}

/** Advances UNO animation queues by a clamped frame delta. */
export function tickUnoAnim(anim: UnoAnimState, delta: number, paused: boolean): void {
  if (paused) return;
  const dt = Math.min(delta, 0.08);
  if (anim.flights.length > 0) advanceTimedList(anim.flights, dt);
  if (anim.burstRings.length > 0) advanceTimedList(anim.burstRings, dt);
  if (anim.confetti.length > 0) advanceTimedList(anim.confetti, dt);
}
