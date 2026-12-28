import { describe, expect, it } from 'vitest';
import { buildRouteUrl, parseAppRoute } from '../appRouter';

describe('parseAppRoute', () => {
  it('parses portal root and unknown paths', () => {
    expect(parseAppRoute('/', '')).toEqual({ kind: 'portal' });
    expect(parseAppRoute('/unknown/path', '')).toEqual({ kind: 'portal' });
    expect(parseAppRoute('/games/INVALID_ID', '')).toEqual({ kind: 'portal' });
  });

  it('parses game routes with and without valid room query', () => {
    expect(parseAppRoute('/games/monopoly', '')).toEqual({ kind: 'game', gameId: 'monopoly' });
    expect(parseAppRoute('/games/monopoly', '?room=abc234')).toEqual({
      kind: 'game',
      gameId: 'monopoly',
      roomCode: 'ABC234',
    });
    expect(parseAppRoute('/games/bau-cua/', '?room=bad')).toEqual({
      kind: 'game',
      gameId: 'bau-cua',
    });
  });

  it('parses room routes and legacy root invite query params', () => {
    expect(parseAppRoute('/room/xyz234', '')).toEqual({ kind: 'room', roomCode: 'XYZ234' });
    expect(parseAppRoute('/', '?room=ABC234')).toEqual({ kind: 'room', roomCode: 'ABC234' });
  });

  it('falls back to portal for invalid room codes', () => {
    expect(parseAppRoute('/room/IO0123', '')).toEqual({ kind: 'portal' });
    expect(parseAppRoute('/room/123', '')).toEqual({ kind: 'portal' });
    expect(parseAppRoute('/', '?room=NOPE')).toEqual({ kind: 'portal' });
  });
});

describe('buildRouteUrl', () => {
  it('serializes portal, game, and room routes into normalized URLs', () => {
    expect(buildRouteUrl({ kind: 'portal' })).toBe('/');
    expect(buildRouteUrl({ kind: 'game', gameId: 'monopoly' })).toBe('/games/monopoly');
    expect(buildRouteUrl({ kind: 'game', gameId: 'monopoly', roomCode: 'abc234' })).toBe(
      '/games/monopoly?room=ABC234',
    );
    expect(buildRouteUrl({ kind: 'room', roomCode: 'xyz234' })).toBe('/room/XYZ234');
  });
});
