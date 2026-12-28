import { type SoundEffectId, soundEngine } from '@bil/audio';
import type { ImpactCalloutTone } from '@bil/ui';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Declarative audio + visual juice recipe triggered when a domain event arrives. */
export interface GameJuiceRule<TEvent> {
  sfx?:
    | SoundEffectId
    | readonly SoundEffectId[]
    | ((event: TEvent) => SoundEffectId | readonly SoundEffectId[] | null);
  callout?: string | ((event: TEvent) => string | null);
  tone?: ImpactCalloutTone;
  shake?: boolean | ((event: TEvent) => boolean);
  confetti?: boolean | ((event: TEvent) => boolean);
}

/** Partial map of domain event types to synchronized audio/motion choreography rules. */
export type GameJuiceMap<TEvent extends { readonly type: string }> = {
  [K in TEvent['type']]?: GameJuiceRule<Extract<TEvent, { readonly type: K }>>;
};

/** Active callout state returned by useGameJuice for rendering ImpactCallout. */
export interface ActiveJuiceCallout {
  text: string;
  key: number;
  tone: ImpactCalloutTone;
}

/** Pure outcome produced by evaluating a single GameJuiceRule against a domain event. */
export interface ResolvedJuiceEvent {
  sfx: SoundEffectId[];
  callout: { text: string; tone: ImpactCalloutTone } | null;
  shake: boolean;
  confetti: boolean;
}

function resolveFlag<TEvent>(flag: boolean | ((ev: TEvent) => boolean) | undefined, ev: TEvent) {
  return typeof flag === 'function' ? flag(ev) : Boolean(flag);
}

/** Evaluate a declarative juice rule against a domain event into pure SFX and visual triggers. */
export function resolveJuiceEvent<TEvent>(
  rule: GameJuiceRule<TEvent>,
  event: TEvent,
): ResolvedJuiceEvent {
  const rawSfx = typeof rule.sfx === 'function' ? rule.sfx(event) : rule.sfx;
  const sfx: SoundEffectId[] = !rawSfx
    ? []
    : Array.isArray(rawSfx)
      ? [...rawSfx]
      : [rawSfx as SoundEffectId];
  const text = typeof rule.callout === 'function' ? rule.callout(event) : rule.callout;
  return {
    sfx,
    callout: text ? { text, tone: rule.tone ?? 'gold' } : null,
    shake: resolveFlag(rule.shake, event),
    confetti: resolveFlag(rule.confetti, event),
  };
}

function applySingleJuiceRule<TEvent>(
  rule: GameJuiceRule<TEvent>,
  event: TEvent,
  handlers: {
    onCallout: (text: string, tone: ImpactCalloutTone) => void;
    onShake: () => void;
    onConfetti: () => void;
  },
): void {
  const resolved = resolveJuiceEvent(rule, event);
  for (const id of resolved.sfx) soundEngine.play(id);
  if (resolved.callout) handlers.onCallout(resolved.callout.text, resolved.callout.tone);
  if (resolved.shake) handlers.onShake();
  if (resolved.confetti) handlers.onConfetti();
}

/** Normalize an optional ActiveJuiceCallout with fallback text, key, and tone for ImpactCallout. */
export function resolveCalloutProps(
  callout: ActiveJuiceCallout | null | undefined,
  fallbackText: string | null = null,
  fallbackKey: string | number = 0,
  fallbackTone: ImpactCalloutTone = 'gold',
) {
  return {
    text: callout?.text ?? fallbackText,
    triggerKey: callout?.key ?? fallbackKey,
    tone: callout?.tone ?? fallbackTone,
  };
}

/** Orchestrate synchronized SFX, ImpactCallout banners, screen shake, and confetti from domain events. */
export function useGameJuice<TEvent extends { readonly type: string }>(map: GameJuiceMap<TEvent>) {
  const [callout, setCallout] = useState<ActiveJuiceCallout | null>(null);
  const [shaking, setShaking] = useState(false);
  const [confetti, setConfetti] = useState(false);

  const mapRef = useRef(map);
  mapRef.current = map;
  const seqRef = useRef(0);
  const shakeTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (confettiTimerRef.current !== null) window.clearTimeout(confettiTimerRef.current);
    },
    [],
  );

  const triggerShake = useCallback(() => {
    setShaking(true);
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      setShaking(false);
      shakeTimerRef.current = null;
    }, 450);
  }, []);

  const triggerConfetti = useCallback(() => {
    setConfetti(true);
    if (confettiTimerRef.current !== null) window.clearTimeout(confettiTimerRef.current);
    confettiTimerRef.current = window.setTimeout(() => {
      setConfetti(false);
      confettiTimerRef.current = null;
    }, 2100);
  }, []);

  const playEvents = useCallback(
    (events: readonly TEvent[]) => {
      const onCallout = (text: string, tone: ImpactCalloutTone) => {
        seqRef.current += 1;
        setCallout({ text, key: seqRef.current, tone });
      };
      for (const event of events) {
        const rule = mapRef.current[event.type as TEvent['type']] as
          | GameJuiceRule<TEvent>
          | undefined;
        if (rule)
          applySingleJuiceRule(rule, event, {
            onCallout,
            onShake: triggerShake,
            onConfetti: triggerConfetti,
          });
      }
    },
    [triggerConfetti, triggerShake],
  );

  const resetJuice = useCallback(() => {
    setCallout(null);
    setShaking(false);
    setConfetti(false);
  }, []);

  return {
    callout,
    shaking,
    confetti,
    playEvents,
    resetJuice,
  };
}
