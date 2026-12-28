import { createElement, type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { UI_COPY } from '../i18n/translations';
import { HandFan, PlayerSeatStrip, PlayingCard, type SeatStripItem } from '../primitives';

describe('PlayingCard', () => {
  it('renders an interactive button when onClick is provided and a div when decorative', () => {
    const interactive = PlayingCard({
      label: '+2',
      tone: 'red',
      playable: true,
      selected: true,
      testId: 'uno-card-1',
      onClick: () => undefined,
    }) as ReactElement<Record<string, unknown>>;

    expect(interactive.type).toBe('button');
    expect(interactive.props.type).toBe('button');
    expect(interactive.props.disabled).toBe(false);
    expect(interactive.props['data-testid']).toBe('uno-card-1');
    expect(interactive.props['aria-pressed']).toBe(true);

    const decorative = PlayingCard({
      label: '7',
      tone: 'blue',
      faceDown: true,
      ariaLabel: 'Draw pile',
    }) as ReactElement<Record<string, unknown>>;

    expect(decorative.type).toBe('div');
    expect(decorative.props.role).toBe('img');
    expect(decorative.props['aria-label']).toBe('Draw pile');
  });
});

describe('HandFan', () => {
  it('renders emptyText when no children are present and wraps cards when populated', () => {
    const emptyEl = HandFan({
      children: null,
      emptyText: 'Empty hand',
      ariaLabel: 'Player hand',
    }) as ReactElement<Record<string, unknown>>;

    expect(emptyEl.props.children).toBe('Empty hand');
    expect(emptyEl.props['aria-label']).toBe('Player hand');

    const card = createElement(PlayingCard, { key: 'c1', label: '5', tone: 'green' });
    const populatedEl = HandFan({
      children: [card],
      ariaLabel: 'Player hand',
    }) as ReactElement<{ children: ReactElement<{ children: unknown[] }> }>;

    expect(populatedEl.props.children.props.children).toHaveLength(1);
  });
});

describe('PlayerSeatStrip', () => {
  it('renders a seat item for each player in the strip', () => {
    const seats: SeatStripItem[] = [
      {
        id: 'p1',
        name: 'Minh',
        avatar: 'tophat',
        color: '#ef4444',
        isActive: true,
        isLocal: true,
        badgeText: '1 lá',
        alertText: 'UNO!',
      },
      {
        id: 'p2',
        name: 'Bot An',
        avatar: 'car',
        color: '#3b82f6',
        isActive: false,
        isBot: true,
        connected: false,
        badgeText: '4 lá',
        actionLabel: 'Bắt lỗi UNO!',
        actionTestId: 'catch-uno-p2',
        onAction: () => undefined,
      },
    ];

    const el = PlayerSeatStrip({ seats }) as ReactElement<{ children: unknown[] }>;
    expect(el.props.children).toHaveLength(2);
  });
});

describe('UNO UI_COPY keys', () => {
  const REQUIRED_UNO_KEYS = [
    'unoTitle',
    'unoSubtitle',
    'unoHandSizeLabel',
    'unoStackDrawTwo',
    'unoStackWildFour',
    'unoDrawPile',
    'unoPassTurn',
    'unoCallUno',
    'unoCatchUno',
    'unoChooseColor',
    'unoColorRed',
    'unoColorYellow',
    'unoColorGreen',
    'unoColorBlue',
    'unoDirectionCw',
    'unoDirectionCcw',
    'unoDrawStackBanner',
    'unoCardsUnit',
    'unoYourTurn',
    'unoWaitingTurn',
    'unoWinnerTitle',
    'unoPlayAgain',
    'unoModeOffline',
    'unoModeOnline',
    'unoPlayerCountLabel',
    'unoStartOffline',
    'unoBackLobby',
    'unoSpectatorBadge',
  ] as const;

  it('defines non-empty vi and en values for every UNO copy key', () => {
    for (const key of REQUIRED_UNO_KEYS) {
      expect(UI_COPY.vi[key].trim().length).toBeGreaterThan(0);
      expect(UI_COPY.en[key].trim().length).toBeGreaterThan(0);
    }
  });
});
