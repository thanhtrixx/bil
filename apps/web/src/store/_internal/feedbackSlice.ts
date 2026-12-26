import { soundEngine } from '@bil/audio';
import type { DomainEvent, GameState, Language } from '@bil/engine';
import { useAnimationDirector } from '@bil/scene-3d';
import type { OnlineEmoteId } from '@bil/shared';
import { type ActiveBanner, type ActiveCardOverlay, UI_COPY } from '@bil/ui';
import { type BotChatterMood, deriveEventFeedback } from './eventFeedback';
import type { StoreGet, StoreSet } from './storeTypes';

/** Encapsulated UI feedback timers and event-processing helpers for the store. */
export interface FeedbackHelpers {
  triggerBanner: (
    kind: NonNullable<ActiveBanner>['kind'],
    text: string,
    tone: NonNullable<ActiveBanner>['tone'],
  ) => void;
  triggerChatter: (playerId: string, mood: BotChatterMood, lang: Language) => void;
  triggerEmote: (playerId: string, emoteId: OnlineEmoteId) => void;
  clearFeedbackTimers: () => void;
  processEventsAndFeedback: (
    events: readonly DomainEvent[],
    nextState: GameState,
  ) => { nextEvents: DomainEvent[]; nextCard: ActiveCardOverlay };
}

/** Create encapsulated banner, chatter, emote, and DomainEvent feedback helpers. */
export function createFeedbackHelpers(set: StoreSet, get: StoreGet): FeedbackHelpers {
  let bannerIdSeq = 1;
  let bannerTimer: number | null = null;
  let chatterTimer: number | null = null;
  let emoteTimer: number | null = null;

  const triggerBanner: FeedbackHelpers['triggerBanner'] = (kind, text, tone) => {
    if (bannerTimer) window.clearTimeout(bannerTimer);
    const banner: ActiveBanner = { id: bannerIdSeq++, kind, text, tone };
    set({ activeBanner: banner });
    bannerTimer = window.setTimeout(() => {
      if (get().activeBanner?.id === banner.id) {
        set({ activeBanner: null });
      }
    }, 2400);
  };

  const triggerChatter: FeedbackHelpers['triggerChatter'] = (playerId, mood, lang) => {
    if (!get().botChatterEnabled) return;
    const lines = UI_COPY[lang].botChatter[mood];
    const idx = (bannerIdSeq + playerId.length) % lines.length;
    const text = lines[idx] ?? lines[0]!;
    if (chatterTimer) window.clearTimeout(chatterTimer);
    set({ botChatter: { playerId, text } });
    chatterTimer = window.setTimeout(() => {
      set({ botChatter: null });
    }, 2600);
  };

  const triggerEmote: FeedbackHelpers['triggerEmote'] = (playerId, emoteId) => {
    if (emoteTimer) window.clearTimeout(emoteTimer);
    set({ onlineEmote: { playerId, emoteId } });
    emoteTimer = window.setTimeout(() => {
      set({ onlineEmote: null });
    }, 2600);
  };

  const clearFeedbackTimers: FeedbackHelpers['clearFeedbackTimers'] = () => {
    if (bannerTimer) window.clearTimeout(bannerTimer);
    if (chatterTimer) window.clearTimeout(chatterTimer);
    if (emoteTimer) window.clearTimeout(emoteTimer);
    bannerTimer = null;
    chatterTimer = null;
    emoteTimer = null;
  };

  const processEventsAndFeedback: FeedbackHelpers['processEventsAndFeedback'] = (
    events,
    nextState,
  ) => {
    useAnimationDirector.getState().enqueueEvents(events, nextState);
    soundEngine.playForEvents(events);
    const nextEvents = [...get().recentEvents, ...events].slice(-300);
    const lang = get().language;
    const localOnlineId = get().onlineMode ? get().onlinePlayerId : null;
    const feedback = deriveEventFeedback(events, nextState, lang, get().activeCard, localOnlineId);
    if (feedback.banner) {
      triggerBanner(feedback.banner.kind, feedback.banner.text, feedback.banner.tone);
    }
    if (feedback.chatter) {
      triggerChatter(feedback.chatter.playerId, feedback.chatter.mood, lang);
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
