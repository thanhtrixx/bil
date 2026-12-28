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

function playResolvedSfx<TEvent>(rule: GameJuiceRule<TEvent>, event: TEvent): void {
  if (!rule.sfx) return;
  const resolved = typeof rule.sfx === 'function' ? rule.sfx(event) : rule.sfx;
  if (!resolved) return;
  const list = Array.isArray(resolved) ? resolved : [resolved];
  for (const id of list) soundEngine.play(id as SoundEffectId);
}

function resolveFlag<TEvent>(flag: boolean | ((ev: TEvent) => boolean) | undefined, ev: TEvent) {
  return typeof flag === 'function' ? flag(ev) : Boolean(flag);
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
  playResolvedSfx(rule, event);
  const text = typeof rule.callout === 'function' ? rule.callout(event) : rule.callout;
  if (text) handlers.onCallout(text, rule.tone ?? 'gold');
  if (resolveFlag(rule.shake, event)) handlers.onShake();
  if (resolveFlag(rule.confetti, event)) handlers.onConfetti();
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
