import { nextMulberry32 } from '@bil/shared';
import * as THREE from 'three';

type BoardMapThemeId = 'vietnam' | 'international';

/** Bundle of albedo, bump, and optional roughness procedural textures. */
export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, THREE.CanvasTexture>();
let textureRefCount = 0;

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    const step = nextMulberry32(state);
    state = step.nextState;
    return step.value;
  };
}

/** Create an offscreen 2D canvas and context with the given dimensions. */
export function makeCanvas(
  width: number,
  height = width,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')!];
}

function finalizeTexture(
  key: string,
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeat: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 16;
  if (repeat > 0) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

function drawWalnutGrainLine(
  ctx: CanvasRenderingContext2D,
  size: number,
  y: number,
  amp: number,
  freq: number,
  phase: number,
): void {
  ctx.beginPath();
  for (let x = 0; x <= size; x += 16) {
    const wy = y + Math.sin(x * freq + phase) * amp;
    if (x === 0) ctx.moveTo(x, wy);
    else ctx.lineTo(x, wy);
  }
  ctx.stroke();
}

function buildWalnutCanvases(size: number): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const [albedo, aCtx] = makeCanvas(size);
  const [bump, bCtx] = makeCanvas(size);
  const [rough, rCtx] = makeCanvas(size);
  const rand = createRng(4207);

  aCtx.fillStyle = '#4e2e19';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#8c8c8c';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 190; i++) {
    const y = rand() * size;
    const dark = rand() > 0.45;
    const amp = 2 + rand() * 8;
    const freq = 0.008 + rand() * 0.015;
    const phase = rand() * Math.PI * 2;

    aCtx.strokeStyle = dark
      ? `rgba(34, 17, 8, ${0.14 + rand() * 0.24})`
      : `rgba(116, 72, 40, ${0.1 + rand() * 0.2})`;
    aCtx.lineWidth = 1 + rand() * 4.5;
    drawWalnutGrainLine(aCtx, size, y, amp, freq, phase);

    bCtx.strokeStyle = dark ? 'rgba(40, 40, 40, 0.28)' : 'rgba(215, 215, 215, 0.2)';
    bCtx.lineWidth = 1 + rand() * 3;
    drawWalnutGrainLine(bCtx, size, y, amp, freq, phase);

    rCtx.strokeStyle = dark ? 'rgba(175, 175, 175, 0.25)' : 'rgba(105, 105, 105, 0.22)';
    rCtx.lineWidth = 1.5 + rand() * 3.5;
    drawWalnutGrainLine(rCtx, size, y, amp, freq, phase);
  }

  for (let p = 0; p < 420; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const pw = 6 + rand() * 18;
    aCtx.fillStyle = 'rgba(24, 11, 5, 0.16)';
    aCtx.fillRect(px, py, pw, 1.2);
    bCtx.fillStyle = 'rgba(25, 25, 25, 0.32)';
    bCtx.fillRect(px, py, pw, 1.2);
  }

  return { albedo, bump, rough };
}

/** Returns cached procedural dark walnut PBR texture set (albedo, bump, roughness). */
export function getWalnutWoodTextures(): PbrTextureSet {
  const cachedMap = textureCache.get('walnut:map');
  const cachedBump = textureCache.get('walnut:bump');
  const cachedRough = textureCache.get('walnut:rough');
  if (cachedMap && cachedBump && cachedRough) {
    return { map: cachedMap, bumpMap: cachedBump, roughnessMap: cachedRough };
  }

  const { albedo, bump, rough } = buildWalnutCanvases(512);
  return {
    map: finalizeTexture('walnut:map', albedo, true, 2),
    bumpMap: finalizeTexture('walnut:bump', bump, false, 2),
    roughnessMap: finalizeTexture('walnut:rough', rough, false, 2),
  };
}

function buildBaizeCanvases(size: number): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
} {
  const [albedo, aCtx] = makeCanvas(size);
  const [bump, bCtx] = makeCanvas(size);
  const rand = createRng(9103);

  aCtx.fillStyle = '#0f2b20';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const light = rand() > 0.5;
    const len = 2 + rand() * 4;
    aCtx.fillStyle = light ? 'rgba(32, 84, 64, 0.25)' : 'rgba(6, 18, 13, 0.30)';
    aCtx.fillRect(x, y, len, 1.2);
    aCtx.fillRect(x, y, 1.2, len);

    bCtx.fillStyle = light ? 'rgba(175, 175, 175, 0.26)' : 'rgba(75, 75, 75, 0.26)';
    bCtx.fillRect(x, y, 2, 2);
  }

  return { albedo, bump };
}

/** Returns cached procedural emerald baize felt PBR textures for the parlor tabletop. */
export function getBaizeFeltTextures(): PbrTextureSet {
  const cachedMap = textureCache.get('baize:map');
  const cachedBump = textureCache.get('baize:bump');
  if (cachedMap && cachedBump) {
    return { map: cachedMap, bumpMap: cachedBump };
  }

  const { albedo, bump } = buildBaizeCanvases(512);
  return {
    map: finalizeTexture('baize:map', albedo, true, 10),
    bumpMap: finalizeTexture('baize:bump', bump, false, 10),
  };
}

interface CourtyardStoneTheme {
  seed: number;
  gradInner: string;
  gradOuter: string;
  gridStroke: string;
  borderStroke: string;
  veinCount: number;
  veinRgb: string;
  veinAlphaBase: number;
  veinAlphaRange: number;
}

const COURTYARD_STONE_THEMES: Record<BoardMapThemeId, CourtyardStoneTheme> = {
  vietnam: {
    seed: 1337,
    gradInner: '#e5dec8',
    gradOuter: '#cbc0a2',
    gridStroke: 'rgba(116, 98, 70, 0.32)',
    borderStroke: 'rgba(184, 146, 68, 0.35)',
    veinCount: 14,
    veinRgb: '176, 156, 120',
    veinAlphaBase: 0.08,
    veinAlphaRange: 0.08,
  },
  international: {
    seed: 7331,
    gradInner: '#e3e9f1',
    gradOuter: '#c5d0df',
    gridStroke: 'rgba(104, 118, 138, 0.30)',
    borderStroke: 'rgba(148, 163, 184, 0.45)',
    veinCount: 26,
    veinRgb: '148, 163, 184',
    veinAlphaBase: 0.09,
    veinAlphaRange: 0.11,
  },
};

function drawCourtyardTileGrid(
  aCtx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  size: number,
  theme: CourtyardStoneTheme,
): void {
  const step = size / 8;
  aCtx.strokeStyle = theme.gridStroke;
  aCtx.lineWidth = 2;
  bCtx.strokeStyle = 'rgba(45, 45, 45, 0.45)';
  bCtx.lineWidth = 2.5;

  for (let i = 1; i < 8; i++) {
    const pos = i * step;
    aCtx.beginPath();
    aCtx.moveTo(pos, 0);
    aCtx.lineTo(pos, size);
    aCtx.moveTo(0, pos);
    aCtx.lineTo(size, pos);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(pos, 0);
    bCtx.lineTo(pos, size);
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
  }
}

function drawMarbleVeins(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
  theme: CourtyardStoneTheme,
): void {
  for (let i = 0; i < theme.veinCount; i++) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let seg = 0; seg < 6; seg++) {
      x += (rand() - 0.3) * 85;
      y += (rand() - 0.5) * 70;
      ctx.lineTo(x, y);
    }
    const alpha = theme.veinAlphaBase + rand() * theme.veinAlphaRange;
    ctx.strokeStyle = `rgba(${theme.veinRgb}, ${alpha})`;
    ctx.lineWidth = 1 + rand() * 2.2;
    ctx.stroke();
  }
}

function buildCourtyardCanvases(
  size: number,
  mapId: BoardMapThemeId,
): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const theme = COURTYARD_STONE_THEMES[mapId];
  const [albedo, aCtx] = makeCanvas(size);
  const [bump, bCtx] = makeCanvas(size);
  const rand = createRng(theme.seed);

  const grad = aCtx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.12,
    size / 2,
    size / 2,
    size * 0.72,
  );
  grad.addColorStop(0, theme.gradInner);
  grad.addColorStop(1, theme.gradOuter);
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);

  drawMarbleVeins(aCtx, size, rand, theme);

  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const light = rand() > 0.5;
    aCtx.fillStyle = light ? 'rgba(255, 255, 255, 0.14)' : 'rgba(72, 62, 48, 0.09)';
    aCtx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = light ? 'rgba(155, 155, 155, 0.18)' : 'rgba(95, 95, 95, 0.18)';
    bCtx.fillRect(x, y, 2, 2);
  }

  drawCourtyardTileGrid(aCtx, bCtx, size, theme);

  aCtx.strokeStyle = theme.borderStroke;
  aCtx.lineWidth = 4;
  aCtx.strokeRect(10, 10, size - 20, size - 20);

  return { albedo, bump };
}

/** Returns cached procedural courtyard stone/marble PBR textures for the active map. */
export function getCourtyardStoneTextures(mapId: BoardMapThemeId): PbrTextureSet {
  const mapKey = `courtyard:${mapId}:map`;
  const bumpKey = `courtyard:${mapId}:bump`;
  const cachedMap = textureCache.get(mapKey);
  const cachedBump = textureCache.get(bumpKey);
  if (cachedMap && cachedBump) {
    return { map: cachedMap, bumpMap: cachedBump };
  }

  const { albedo, bump } = buildCourtyardCanvases(512, mapId);
  return {
    map: finalizeTexture(mapKey, albedo, true, 0),
    bumpMap: finalizeTexture(bumpKey, bump, false, 0),
  };
}

/** Returns a soft rounded-square ambient occlusion shadow texture for grounding the board frame. */
export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact:ao';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);

  const layers = 14;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const pad = 10 + t * 28;
    const alpha = 0.03 + t * 0.075;
    ctx.fillStyle = `rgba(4, 10, 7, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, 26 - t * 14);
    ctx.fill();
  }

  return finalizeTexture(key, canvas, false, 0);
}

function drawCardOrnament(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: 'chance' | 'chest',
): void {
  const isChance = kind === 'chance';
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, isChance ? '#ea580c' : '#0369a1');
  grad.addColorStop(1, isChance ? '#c2410c' : '#075985');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isChance ? '#fde68a' : '#bae6fd';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.fillStyle = isChance ? 'rgba(255, 247, 237, 0.16)' : 'rgba(224, 242, 254, 0.16)';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef3c7';
  if (isChance) {
    ctx.font = 'bold 88px Georgia, serif';
    ctx.fillText('?', w / 2, h / 2 + 4);
  } else {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(w / 2 - 34, h / 2 - 22, 68, 44);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 4;
    ctx.strokeRect(w / 2 - 34, h / 2 - 22, 68, 44);
    ctx.fillStyle = '#075985';
    ctx.fillRect(w / 2 - 34, h / 2 - 6, 68, 8);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(w / 2 - 6, h / 2 - 10, 12, 16);
  }
}

/** Returns cached procedural printed card-back textures for Chance and Community Chest stacks. */
export function getCardDeckTextures(): {
  chance: THREE.CanvasTexture;
  chest: THREE.CanvasTexture;
} {
  const cKey = 'card:chance';
  const kKey = 'card:chest';
  const cachedC = textureCache.get(cKey);
  const cachedK = textureCache.get(kKey);
  if (cachedC && cachedK) return { chance: cachedC, chest: cachedK };

  const deckSize = 512;
  const [cCanvas, cCtx] = makeCanvas(deckSize);
  cCtx.scale(2, 2);
  drawCardOrnament(cCtx, 256, 256, 'chance');
  const [kCanvas, kCtx] = makeCanvas(deckSize);
  kCtx.scale(2, 2);
  drawCardOrnament(kCtx, 256, 256, 'chest');

  return {
    chance: finalizeTexture(cKey, cCanvas, true, 0),
    chest: finalizeTexture(kKey, kCanvas, true, 0),
  };
}

/** Increments the ref-count for cached procedural textures (pair with releaseProceduralTextures). */
export function acquireProceduralTextures(): void {
  textureRefCount += 1;
}

/** Decrements the ref-count and disposes cached procedural textures when zero users remain. */
export function releaseProceduralTextures(): void {
  textureRefCount = Math.max(0, textureRefCount - 1);
  if (textureRefCount === 0) disposeProceduralTextures();
}

/** Disposes all cached procedural PBR textures to free GPU memory and resets the ref-count. */
export function disposeProceduralTextures(): void {
  textureRefCount = 0;
  for (const tex of textureCache.values()) tex.dispose();
  textureCache.clear();
}
