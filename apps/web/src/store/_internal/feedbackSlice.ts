import { soundEngine } from '@bil/audio';
import type { DomainEvent, GameState, Language } from '@bil/engine';
import { useAnimationDirector } from '@bil/scene-3d';
import type { OnlineEmoteId } from '@bil/shared';
import { type ActiveBanner, UI_COPY } from '@bil/ui';
import { type BotChatterMood, deriveEventFeedback } from './eventFeedback';
import type { StoreGet, StoreSet } from './storeTypes';

const TIMER_KEYS = ['banner', 'chatter', 'emote'] as const;
type TimerKey = (typeof TIMER_KEYS)[number];

/** Encapsulated UI feedback timers and event-processing helpers for the store. */
export type FeedbackHelpers = ReturnType<typeof createFeedbackHelpers>;

/** Create encapsulated banner, chatter, emote, and DomainEvent feedback helpers. */
export function createFeedbackHelpers(set: StoreSet, get: StoreGet) {
  let bannerIdSeq = 1;
  const timers: Record<TimerKey, number | null> = { banner: null, chatter: null, emote: null };

  const schedule = (key: TimerKey, ms: number, onExpire: () => void) => {
    if (timers[key]) window.clearTimeout(timers[key]);
    timers[key] = window.setTimeout(onExpire, ms);
  };

  const triggerBanner = (
    kind: NonNullable<ActiveBanner>['kind'],
    text: string,
    tone: NonNullable<ActiveBanner>['tone'],
  ) => {
    const banner: ActiveBanner = { id: bannerIdSeq++, kind, text, tone };
    set({ activeBanner: banner });
    schedule('banner', 2400, () => {
      if (get().activeBanner?.id === banner.id) set({ activeBanner: null });
    });
  };

  const triggerChatter = (playerId: string, mood: BotChatterMood, lang: Language) => {
    if (!get().botChatterEnabled) return;
    const lines = UI_COPY[lang].botChatter[mood];
    const text = lines[(bannerIdSeq + playerId.length) % lines.length] ?? lines[0]!;
    set({ botChatter: { playerId, text } });
    schedule('chatter', 2600, () => set({ botChatter: null }));
  };

  const triggerEmote = (playerId: string, emoteId: OnlineEmoteId) => {
    set({ onlineEmote: { playerId, emoteId } });
    schedule('emote', 2600, () => set({ onlineEmote: null }));
  };

  const clearFeedbackTimers = () => {
    for (const key of TIMER_KEYS) {
      if (timers[key]) window.clearTimeout(timers[key]);
      timers[key] = null;
    }
  };

  const processEventsAndFeedback = (events: readonly DomainEvent[], nextState: GameState) => {
    useAnimationDirector.getState().enqueueEvents(events, nextState);
    soundEngine.playForEvents(events);
    const { recentEvents, language, onlineMode, onlinePlayerId, activeCard } = get();
    const nextEvents = [...recentEvents, ...events].slice(-300);
    const feedback = deriveEventFeedback(
      events,
      nextState,
      language,
      activeCard,
      onlineMode ? onlinePlayerId : null,
    );
    if (feedback.banner) {
      triggerBanner(feedback.banner.kind, feedback.banner.text, feedback.banner.tone);
    }
    if (feedback.chatter) {
      triggerChatter(feedback.chatter.playerId, feedback.chatter.mood, language);
    }
    return { nextEvents, nextCard: feedback.nextCard };
  };

  return {
    triggerBanner,
    triggerChatter,
    triggerEmote,
    clearFeedbackTimers,
    processEventsAndFeedback,
  };
}
