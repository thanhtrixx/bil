import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { UI_COPY } from '../i18n/translations';
import { ChipAmountPicker, GameWinnerOverlay } from '../primitives';

describe('ChipAmountPicker', () => {
  it('renders chip buttons, highlights selected chip, and disables chips over maxAmount', () => {
    const onSelect = vi.fn();
    const el = ChipAmountPicker({
      amounts: [10, 25, 50, 100],
      selectedAmount: 25,
      maxAmount: 50,
      ariaLabel: 'Select chip amount',
      onSelect,
    }) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>;

    expect(el.props.children).toHaveLength(4);

    const [chip10, chip25, chip50, chip100] = el.props.children;
    if (!chip10 || !chip25 || !chip50 || !chip100) {
      throw new Error('Expected 4 chip buttons');
    }

    expect(chip10.props['data-testid']).toBe('chip-amount-10');
    expect(chip10.props.disabled).toBe(false);
    expect(chip10.props['aria-pressed']).toBe(false);

    expect(chip25.props['data-testid']).toBe('chip-amount-25');
    expect(chip25.props['aria-pressed']).toBe(true);
    expect(String(chip25.props.className)).toContain('ring-amber-300');

    expect(chip50.props.disabled).toBe(false);
    expect(chip100.props.disabled).toBe(true);

    (chip50.props.onClick as () => void)();
    expect(onSelect).toHaveBeenCalledWith(50);
  });

  it('disables every chip button when disabled is true', () => {
    const el = ChipAmountPicker({
      amounts: [10, 50],
      selectedAmount: 10,
      disabled: true,
      onSelect: () => undefined,
    }) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>;

    expect(el.props.children.every((chip) => chip.props.disabled === true)).toBe(true);
  });
});

describe('Wave 2A UI_COPY keys', () => {
  const REQUIRED_BAU_CUA_KEYS = [
    'bauCuaTitle',
    'bauCuaSubtitle',
    'bauCuaMascotBau',
    'bauCuaMascotCua',
    'bauCuaMascotTom',
    'bauCuaMascotCa',
    'bauCuaMascotGa',
    'bauCuaMascotNai',
    'bauCuaPhaseBetting',
    'bauCuaPhaseRevealed',
    'bauCuaRoundLabel',
    'bauCuaPlaceBet',
    'bauCuaClearBets',
    'bauCuaLockBet',
    'bauCuaLockedBadge',
    'bauCuaRollDice',
    'bauCuaNextRound',
    'bauCuaTotalBet',
    'bauCuaChipsUnit',
    'bauCuaStartingChips',
    'bauCuaMaxRounds',
    'bauCuaStartOffline',
    'bauCuaBackLobby',
    'bauCuaWaitingOthers',
    'bauCuaResultLabel',
    'bauCuaPayoutLabel',
  ] as const;

  const REQUIRED_LO_TO_KEYS = [
    'loToTitle',
    'loToSubtitle',
    'loToDrawNumber',
    'loToLastNumber',
    'loToCalledNumbers',
    'loToClaimKinh',
    'loToRemainingBalls',
    'loToAutoMark',
    'loToWinnerBanner',
    'loToStartOffline',
    'loToBackLobby',
    'loToPlayAgain',
    'loToWrongKinh',
    'loToRoundComplete',
    'loToPlayerCount',
    'loToModeOffline',
    'loToModeOnline',
  ] as const;

  it('defines non-empty vi and en values for every Bau Cua and Lo To copy key', () => {
    for (const key of [...REQUIRED_BAU_CUA_KEYS, ...REQUIRED_LO_TO_KEYS]) {
      expect(UI_COPY.vi[key].trim().length).toBeGreaterThan(0);
      expect(UI_COPY.en[key].trim().length).toBeGreaterThan(0);
    }
  });
});

describe('GameWinnerOverlay', () => {
  it('renders winner dialog with optional leaderboard and restart/lobby buttons', () => {
    const onPlayAgain = vi.fn();
    const onBackToLobby = vi.fn();
    const el = GameWinnerOverlay({
      title: 'Tien Len Winner!',
      winnerName: 'Minh',
      subtitle: 'Cleared hand first',
      leaderboard: [
        { id: 'p1', name: 'Minh', scoreText: '0 cards', highlight: true },
        { id: 'p2', name: 'Lan (Bot)', scoreText: '3 cards' },
      ],
      canRestart: true,
      playAgainLabel: 'Play Again',
      backToLobbyLabel: 'Back to Lobby',
      playAgainTestId: 'tl-play-again',
      onPlayAgain,
      onBackToLobby,
    }) as ReactElement<{
      role: string;
      'aria-modal': string;
      children: [ReactElement<Record<string, unknown>>, ReactElement<{ children: unknown[] }>];
    }>;

    expect(el.props.role).toBe('dialog');
    expect(el.props['aria-modal']).toBe('true');

    const [confettiEl, cardEl] = el.props.children;
    expect(confettiEl.props.theme).toBe('crimson');
    const cardChildren = cardEl.props.children;
    const actionsRow = cardChildren[4] as ReactElement<{
      children: [ReactElement<Record<string, unknown>>, ReactElement<Record<string, unknown>>];
    }>;
    const [playBtn, lobbyBtn] = actionsRow.props.children;
    expect(playBtn.props['data-testid']).toBe('tl-play-again');
    (playBtn.props.onClick as () => void)();
    (lobbyBtn.props.onClick as () => void)();
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
    expect(onBackToLobby).toHaveBeenCalledTimes(1);
  });

  it('omits restart button when canRestart is false', () => {
    const el = GameWinnerOverlay({
      title: 'Winner',
      winnerName: 'An',
      canRestart: false,
      playAgainLabel: 'Again',
      backToLobbyLabel: 'Lobby',
      onPlayAgain: () => undefined,
      onBackToLobby: () => undefined,
    }) as ReactElement<{
      children: [unknown, ReactElement<{ children: unknown[] }>];
    }>;

    const actionsRow = el.props.children[1].props.children[4] as ReactElement<{
      children: [unknown, ReactElement<Record<string, unknown>>];
    }>;
    expect(actionsRow.props.children[0]).toBe(false);
    expect(actionsRow.props.children[1].props.children).toBe('Lobby');
  });
});

describe('Wave 2B UI_COPY keys', () => {
  const REQUIRED_TIEN_LEN_KEYS = [
    'tienLenTitle',
    'tienLenSubtitle',
    'tienLenPlayCards',
    'tienLenPass',
    'tienLenClearSelection',
    'tienLenNewTrick',
    'tienLenBombCut',
    'tienLenMustInclude',
    'tienLenYourTurn',
    'tienLenWaiting',
    'tienLenPassedBadge',
    'tienLenStartOffline',
    'tienLenBackLobby',
    'tienLenPlayAgain',
    'tienLenWinnerTitle',
    'tienLenPlayerCount',
    'tienLenModeOffline',
    'tienLenModeOnline',
    'tienLenCardsUnit',
    'tienLenLastPlay',
  ] as const;

  const REQUIRED_XI_DACH_KEYS = [
    'xiDachTitle',
    'xiDachSubtitle',
    'xiDachDealerBadge',
    'xiDachPlayerBadge',
    'xiDachPhaseBetting',
    'xiDachPhasePlayers',
    'xiDachPhaseDealer',
    'xiDachPhaseRevealed',
    'xiDachRoundLabel',
    'xiDachHit',
    'xiDachStand',
    'xiDachRevealAll',
    'xiDachClearBets',
    'xiDachLockBet',
    'xiDachNextRound',
    'xiDachStartOffline',
    'xiDachBackLobby',
    'xiDachPlayAgain',
    'xiDachWinnerTitle',
    'xiDachChipsUnit',
    'xiDachStartingChips',
    'xiDachMaxRounds',
    'xiDachPlayerCount',
    'xiDachRankXiBang',
    'xiDachRankXiDach',
    'xiDachRankNguLinh',
    'xiDachRankNormal',
    'xiDachRankNon',
    'xiDachRankBust',
    'xiDachHiddenCard',
  ] as const;

  it('defines non-empty vi and en values for every Tien Len and Xi Dach copy key', () => {
    for (const key of [...REQUIRED_TIEN_LEN_KEYS, ...REQUIRED_XI_DACH_KEYS]) {
      expect(UI_COPY.vi[key].trim().length).toBeGreaterThan(0);
      expect(UI_COPY.en[key].trim().length).toBeGreaterThan(0);
    }
  });
});
