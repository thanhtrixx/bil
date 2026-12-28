import { monopolyGameDefinition } from '@bil/engine';
import { bauCuaGameDefinition } from '@bil/game-bau-cua';
import { createGameRegistry } from '@bil/game-core';
import { loToGameDefinition } from '@bil/game-lo-to';
import { tienLenGameDefinition } from '@bil/game-tien-len';
import { unoGameDefinition } from '@bil/game-uno';
import { xiDachGameDefinition } from '@bil/game-xi-dach';

/** Default server GameRegistry containing all production game plugins. */
export const DEFAULT_GAME_REGISTRY = createGameRegistry([
  monopolyGameDefinition,
  unoGameDefinition,
  bauCuaGameDefinition,
  loToGameDefinition,
  tienLenGameDefinition,
  xiDachGameDefinition,
]);
